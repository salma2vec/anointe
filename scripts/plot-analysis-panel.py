"""Optional static research figure: Python + matplotlib. Raw metrics stay in JSON/CSV."""
from pathlib import Path
import json
import sys
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np

if len(sys.argv) != 2:
    raise SystemExit('Usage: python scripts/plot-analysis-panel.py DIRECTORY')
root = Path(sys.argv[1])
if (root / 'preview.svg').exists():
    raise SystemExit('Preview already exists')
summary = json.loads((root / 'summary.json').read_text())
report = json.loads((root / 'results.json').read_text())
plt.rcParams.update({'svg.hashsalt': 'anointe-analysis-v1', 'font.family': 'DejaVu Sans', 'font.size': 9})
fig, axes = plt.subplots(3, 1, figsize=(10, 10), gridspec_kw={'height_ratios': [1.5, 1, 1]})
fig.suptitle('ANOINTE / deterministic monophonic controls', fontsize=15, x=.12, ha='left')
groups = [g for g in summary['groups'] if g['kind'] not in ('silence', 'noise', 'clipped', 'out-of-range')]
x = np.arange(len(groups))
axes[0].bar(x-.18, [g['pitch']['f1'] or 0 for g in groups], width=.36, label='Periodicity + uncertainty gate', color='#315f58')
axes[0].bar(x+.18, [g['zeroCrossing']['f1'] or 0 for g in groups], width=.36, label='Window zero-crossing baseline', color='#b99662')
axes[0].set(ylim=(0,1.12), ylabel='Pitch F1 within 50 cents', xticks=x, xticklabels=[g['kind'].replace('-', '\n') for g in groups])
axes[0].legend(frameon=False, loc='upper right', fontsize=8)
axes[0].set_title('Eligible full windows; all abstentions count against recall', loc='left', fontsize=10)
case = next(c for c in report['cases'] if c['spec']['id']=='48000-220-dropout')
rows = case['frames']
axes[1].plot([r['centerTime'] for r in rows], [r['truth'] or np.nan for r in rows], label='Known frequency', color='#b99662', lw=3, alpha=.6)
axes[1].scatter([r['centerTime'] for r in rows if r['frequency']], [r['frequency'] for r in rows if r['frequency']], s=10, label='Accepted estimate', color='#315f58')
axes[1].set(xlabel='Frame center / seconds', ylabel='Frequency / Hz', ylim=(210,230), title='220 Hz tone with a known dropout / 48 kHz')
axes[1].legend(frameon=False, fontsize=8)
axes[2].hist(summary['onsets']['delayMs'], bins=12, color='#315f58', edgecolor='white')
axes[2].set(xlabel='Available time minus true onset / milliseconds', ylabel='Matched events', title=f"Onsets: {summary['onsets']['matched']} matched / {summary['onsets']['truth']} true / {summary['onsets']['predicted']} predicted (50 ms tolerance)")
for ax in axes:
    ax.spines[['top','right']].set_visible(False)
    ax.grid(axis='y', alpha=.15)
fig.text(.12,.015,'63 synthetic scenes / 16, 44.1 + 48 kHz. Confidence is not a probability. No hardware latency claim.', fontsize=9)
fig.tight_layout(rect=(0,.035,1,.96))
fig.savefig(root/'preview.svg', metadata={'Date': None, 'Creator': f'matplotlib {matplotlib.__version__}'})
print(root/'preview.svg')
