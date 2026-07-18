export const vertexShader = /* glsl */ `
  void main() { gl_Position = vec4(position, 1.0); }
`;

export const fragmentShader = /* glsl */ `
  precision highp float;
  uniform vec2 uResolution;
  uniform float uTime;
  uniform float uPedal;
  uniform float uSilence;
  uniform float uRestraint;
  uniform float uMetal;
  uniform float uBlush;
  uniform float uCharcoal;
  uniform float uPorcelain;
  uniform int uCount;
  uniform vec4 uForms[64];
  uniform vec4 uTraits[64];
  out vec4 outColor;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453123); }
  float noise(vec2 p) {
    vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
  }
  float sdEllipse(vec2 p, vec2 r) { return (length(p/r)-1.0)*min(r.x,r.y); }

  void main() {
    vec2 uv = (gl_FragCoord.xy * 2.0 - uResolution.xy) / min(uResolution.x,uResolution.y);
    vec3 charcoal = vec3(0.091,0.081,0.082);
    vec3 warmBlack = vec3(0.13,0.105,0.108);
    vec3 blush = vec3(0.72,0.50,0.52);
    vec3 silver = vec3(0.69,0.70,0.69);
    vec3 bone = vec3(0.79,0.75,0.69);
    vec3 celadon = vec3(0.49,0.56,0.52);
    float paper = noise(uv*110.0)*0.012 + noise(uv*19.0)*0.018;
    vec3 color = mix(charcoal, warmBlack, smoothstep(-0.7,0.7,uv.y)) + paper;
    float basin = sdEllipse(uv-vec2(-0.06,-0.72),vec2(0.78,0.105));
    color = mix(color, vec3(0.055,0.052,0.051), smoothstep(0.025,-0.08,basin)*0.82);
    float basinRim = exp(-abs(basin)*80.0)*0.19;
    color += silver*basinRim*uMetal;

    for (int i=0;i<64;i++) {
      if (i>=uCount) break;
      vec4 f=uForms[i]; vec4 t=uTraits[i];
      vec2 p=uv-f.xy;
      float age=t.x, energy=t.y, force=t.z, family=t.w;
      float growth=1.0-exp(-age*1.7);
      float breathe=1.0+sin(uTime*0.38+float(i))*0.025*(1.0-uSilence);
      float scale=f.z*growth*breathe;
      float ang=f.w;
      mat2 rot=mat2(cos(ang),-sin(ang),sin(ang),cos(ang)); p=rot*p;

      float field=0.0; float edge=0.0;
      if (force<0.5) {
        float d=sdEllipse(p,vec2(scale*1.42,scale*0.52));
        field=smoothstep(0.045,-0.055,d); edge=exp(-abs(d)*105.0);
        color=mix(color,vec3(0.035,0.034,0.032),field*(0.55+uCharcoal*0.25));
        color+=mix(celadon,silver,0.3)*edge*0.11;
      } else if (force<1.5) {
        float d=sdEllipse(p,vec2(scale*(1.1+t.z*.2),scale*0.72));
        float chamber=abs(sin(atan(p.y,p.x)*5.0+length(p)*26.0));
        field=smoothstep(0.025,-0.04,d); edge=exp(-abs(d)*80.0);
        color=mix(color,mix(blush,bone,0.48+chamber*0.2),field*(0.58+uPorcelain*0.22));
        color+=silver*edge*0.18*uMetal;
        color-=vec3(0.09,0.055,0.06)*field*(1.0-chamber)*uBlush;
      } else {
        float stemX=sin((p.y+0.3)*8.0+ang*3.0)*0.045;
        float stem=abs(p.x-stemX)-0.0055*(1.0+energy);
        float reach=smoothstep(-0.08,0.08,p.y+scale*0.2)*smoothstep(scale*3.5,scale*2.5,p.y);
        edge=exp(-abs(stem)*180.0)*reach;
        color=mix(color,silver,edge*(0.62+uMetal*0.3));
        float bloom=sdEllipse(p-vec2(stemX,scale*2.15),vec2(scale*0.42,scale*0.28));
        float petals=0.5+0.5*cos(atan(p.y-scale*2.15,p.x)*7.0);
        field=smoothstep(0.018,-0.025,bloom)*mix(0.55,1.0,petals);
        color=mix(color,mix(bone,blush,uBlush*0.45),field*0.74);
        color+=silver*exp(-abs(bloom)*105.0)*0.2;
      }
      float pressure=exp(-dot(p,p)/max(0.0005,scale*scale))*energy*exp(-age*2.7);
      color+=mix(blush,silver,force*0.36)*pressure*0.32;
    }
    float vignette=smoothstep(1.35,0.2,length(uv*vec2(0.76,1.0)));
    color*=0.72+vignette*0.34;
    color=mix(color, color*vec3(0.96,0.985,0.98), uSilence*0.16);
    outColor=vec4(color,1.0);
  }
`;
