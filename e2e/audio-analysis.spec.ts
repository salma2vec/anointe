import { productionWorkletAssets } from './production-worklet.mjs';
import { expect, test, type Page } from '@playwright/test';
import { FEATURE_BUFFER_BYTES, FEATURE_COUNT } from '../src/audio/FeatureRingBuffer';

async function startReference(page: Page): Promise<string> {
  await page.goto('/');
  await page.getByRole('button', { name: /enter/i }).click();
  await page.getByRole('button', { name: /^Reference tone/ }).click();
  await expect(page.getByRole('region', { name: 'Audio analysis' })).toBeVisible();
  // Chromium does not expose AudioWorklet module fetches as page requests.
  // Resolve the unique emitted production asset without depending on that event.
  const worklets = productionWorkletAssets();
  expect(worklets).toHaveLength(1);
  await page.getByRole('button', { name: 'Start reference', exact: true }).click();
  await expect(page.getByTestId('pitch-frequency')).toContainText('440.', { timeout: 15_000 });
  return new URL(worklets[0]!, page.url()).href;
}

test('measures a real generated tone through the production AudioWorklet and follows a pitch change', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (error) => errors.push(error.message));
  await startReference(page);
  await expect(page.getByTestId('pitch-status')).toHaveText('pitched');
  await expect(page.getByRole('checkbox', { name: 'Hear reference' })).not.toBeChecked();
  await page.getByRole('combobox', { name: 'Reference frequency' }).selectOption('220');
  await expect(page.getByTestId('pitch-frequency')).toContainText('220.');
  await expect(page.getByTestId('audio-transport')).toHaveText('shared');
  await page.getByRole('button', { name: /ANOINTE/ }).click();
  await expect(page.getByText('Before matter')).toBeVisible();
  expect(errors).toEqual([]);
});

test('offline browser rendering preserves stereo samples and agrees across shared and message analysis transport', async ({ page }) => {
  const workletUrl = await startReference(page);
  await page.getByRole('button', { name: /ANOINTE/ }).click();
  const outputs: { frames: number[][]; maximumError: number }[] = [];
  for (const shared of [false, true]) {
    outputs.push(await page.evaluate(async ({ url, shared, bytes, fields }) => {
      const rate = 48000, length = 28800;
      const context = new OfflineAudioContext(2, length, rate);
      await context.audioWorklet.addModule(url);
      const worklet = new AudioWorkletNode(context, 'anointe-features', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
      const frames: number[][] = [];
      worklet.port.onmessage = (event: MessageEvent<{ type: string; frame?: Float64Array }>) => {
        if (event.data.type === 'frame' && event.data.frame) frames.push(Array.from(event.data.frame));
      };
      let ring: SharedArrayBuffer | null = null;
      if (shared) {
        if (!crossOriginIsolated) throw new Error('Shared transport requires the preview isolation headers');
        ring = new SharedArrayBuffer(bytes); new Int32Array(ring, 0, 4)[0] = 2;
        worklet.port.postMessage({ sab: ring, version: 2 });
      }
      const input = context.createBuffer(2, length, rate);
      for (let channel = 0; channel < 2; channel += 1) {
        const data = input.getChannelData(channel);
        for (let i = 0; i < length; i += 1) data[i] = i >= 4800 && i < 21600 ? .3 / (channel + 1) * Math.sin(2 * Math.PI * 440 * i / rate) : 0;
      }
      const source = context.createBufferSource(); source.buffer = input;
      source.connect(worklet).connect(context.destination); source.start();
      const rendered = await context.startRendering();
      // Posted feature messages are delivered on the browser's control thread.
      await new Promise((resolve) => setTimeout(resolve, 100));
      if (ring) {
        const count = Atomics.load(new Int32Array(ring, 0, 4), 1) >>> 0;
        if (count > 128) throw new Error('Offline test exceeds ring capacity');
        const values = new Float64Array(ring, 528);
        for (let i = 0; i < count; i += 1) frames.push(Array.from(values.subarray(i * fields, (i + 1) * fields)));
      }
      let maximumError = 0;
      for (let channel = 0; channel < 2; channel += 1) {
        const actual = rendered.getChannelData(channel), expected = input.getChannelData(channel);
        for (let i = 0; i < length; i += 1) maximumError = Math.max(maximumError, Math.abs(actual[i]! - expected[i]!));
      }
      worklet.port.close(); worklet.disconnect();
      return { frames, maximumError };
    }, { url: workletUrl, shared, bytes: FEATURE_BUFFER_BYTES, fields: FEATURE_COUNT }));
  }
  expect(outputs[0]!.maximumError).toBeLessThan(1e-6);
  expect(outputs[1]!.maximumError).toBeLessThan(1e-6);
  expect(outputs[0]!.frames.length).toBeGreaterThan(40);
  expect(outputs[1]!.frames).toEqual(outputs[0]!.frames);
  const stable = outputs[0]!.frames.filter((frame) => frame[0]! > .2 && frame[0]! < .4);
  expect(stable.length).toBeGreaterThan(10);
  for (const frame of stable) {
    expect(Math.abs(1200 * Math.log2(frame[18]! / 440))).toBeLessThan(5);
    expect(frame[20]).toBeGreaterThan(.98);
    expect(frame[16]).toBeGreaterThan(frame[0]!);
  }
});
