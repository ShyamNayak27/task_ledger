/*
 * Verdant Watch: the living wallpaper.
 *
 * VW.Scene draws the landscape behind the tracker: a WebGL fragment shader for
 * the sky, water and land, with a 2D canvas on top for leaves, fireflies, reeds
 * and the other small moving things. It follows the real time of day and reacts
 * to the pointer. VW.Footage lets your own clips or photos stand in for the
 * drawn scene.
 */
(function () {
  'use strict';
  const VW = (window.VW = window.VW || {});
  const $ = (s, r) => (r || document).querySelector(s);

  /* ---------- the lake wallpaper: a shader scene, optional footage, and live details drawn on top ---------- */
  const Scene = (function () {
    const glc = $('#sky'),
      fx = $('#fx'),
      g = fx.getContext('2d');
    let W = 0,
      H = 0,
      s = 1,
      hor = 0,
      override = null,
      last = 0,
      T = 0,
      calm = false,
      onDay = null,
      video = false,
      videoSince = 0,
      gl = null,
      glScale = 1;
    const omen = { on: true, w: 0, m: 0, y: 0, n: 0 };
    let nextWake = 1;
    let par = 0,
      parT = 0,
      parY = 0,
      parYT = 0,
      gust = 0,
      nextRing = 2,
      nextStar = 20,
      nextFlock = 6,
      flock = null,
      star = null;
    const U = {},
      reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const hex = (h) => [
      parseInt(h.slice(1, 3), 16),
      parseInt(h.slice(3, 5), 16),
      parseInt(h.slice(5, 7), 16),
    ];
    const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const css = (c, a) =>
      'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + (a == null ? 1 : a) + ')';
    const ss = (a, b, x) => {
      x = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return x * x * (3 - 2 * x);
    };
    const bump = (t, c, w) => Math.max(0, 1 - Math.abs(t - c) / w);
    const R = Math.random;
    const K = [
      [0, '#050a18', '#0b1530', '#16294a'],
      [4.4, '#0a1228', '#1a2748', '#3a3f66'],
      [5.8, '#2b3a6b', '#c4788a', '#ffb27a'],
      [7, '#5b93c9', '#a9cfe6', '#ffe2b0'],
      [9.5, '#3f8fd6', '#8cc6ee', '#dff1e6'],
      [12.5, '#2f86dc', '#7fc4f5', '#e8f7ee'],
      [15.5, '#3d8ad2', '#93c9ea', '#f4ecc8'],
      [17.3, '#4a6fae', '#f0a56a', '#ffcf7a'],
      [18.4, '#2d3566', '#c85f6c', '#ff9a5a'],
      [19.3, '#141c44', '#4a3a70', '#8a5a7a'],
      [20.6, '#0a1128', '#141e40', '#24365a'],
      [24, '#050a18', '#0b1530', '#16294a'],
    ].map((k) => ({ h: k[0], top: hex(k[1]), mid: hex(k[2]), hor: hex(k[3]) }));
    function sky(t) {
      let i = 0;
      while (i < K.length - 2 && t >= K[i + 1].h) i++;
      const a = K[i],
        b = K[i + 1],
        u = (t - a.h) / (b.h - a.h);
      return { top: mix(a.top, b.top, u), mid: mix(a.mid, b.mid, u), hor: mix(a.hor, b.hor, u) };
    }
    const HL = [
      { b: 96, a: 40, f: [0.0031, 0.0074, 0.019], p: [0.4, 2.1, 5] },
      { b: 54, a: 26, f: [0.0042, 0.011, 0.027], p: [3.2, 0.7, 1.9] },
      { b: 20, a: 15, f: [0.0065, 0.017, 0.04], p: [1.1, 4.2, 0.3] },
    ];
    const hy = (i, x) => {
      const L = HL[i],
        n =
          Math.sin((x * L.f[0]) / s + L.p[0]) * 0.6 +
          Math.sin((x * L.f[1]) / s + L.p[1]) * 0.3 +
          Math.sin((x * L.f[2]) / s + L.p[2]) * 0.1;
      return hor - (L.b + L.a * n) * s;
    };
    /* everything the frame needs to know about this hour */
    function state(t) {
      const day = ss(5.2, 7.2, t) * (1 - ss(17.4, 19.6, t)),
        night = 1 - day,
        glow = Math.max(bump(t, 6, 1.3), bump(t, 18.2, 1.5)),
        k = sky(t);
      const sp = (t - 6) / 12.5;
      let sx = -999,
        sy = 0,
        sun = 0,
        el = 0;
      const md = scene === 'meadow',
        hz0 = md ? hor * 0.74 : hor,
        arc = md ? 0.37 : 0.46;
      if (sp > -0.08 && sp < 1.08) {
        sx = W * (0.14 + 0.72 * sp) + par * 0.15;
        el = Math.sin(Math.PI * Math.min(1, Math.max(0, sp)));
        sy = hz0 - el * H * arc + 8;
        sun = ss(-0.08, 0.04, sp) * (1 - ss(0.96, 1.08, sp));
      }
      const tt = t < 12 ? t + 24 : t,
        mp = (tt - 19) / 10.5;
      let mx = -999,
        my = 0,
        moon = 0;
      if (mp > -0.05 && mp < 1.05) {
        mx = W * (0.2 + 0.6 * mp) + par * 0.15;
        my = hz0 - Math.sin(Math.PI * Math.min(1, Math.max(0, mp))) * H * (md ? 0.34 : 0.42) + 6;
        moon = ss(-0.05, 0.06, mp) * (1 - ss(0.94, 1.05, mp)) * Math.max(0.25, night);
      }
      if (!md) {
        k.top = mix(k.top, [146, 176, 186], 0.4 * day);
        k.mid = mix(k.mid, [198, 212, 206], 0.5 * day);
        k.hor = mix(k.hor, [228, 232, 216], 0.55 * day);
      }
      const tree = mix(mix([30, 56, 42], k.hor, 0.1 * glow), [5, 12, 11], night * 0.93),
        fog = mix(mix(k.hor, [214, 222, 206], 0.5 * day), [16, 24, 34], night * 0.7);
      return {
        tree: tree,
        fog: fog,
        day: day,
        night: night,
        glow: glow,
        k: k,
        sx: sx,
        sy: sy,
        sun: sun,
        el: el,
        core: mix(hex('#ff8a4a'), hex('#fff7dc'), Math.min(1, el * 1.6)),
        mx: mx,
        my: my,
        moon: moon,
        mist: bump(t, 6.2, 1.9),
        c0: mix(tree, fog, 0.7),
        c1: mix(tree, fog, 0.4),
        c2: tree,
      };
    }

    /* the shader: sky, sun rays, moon, stars, drifting cloud, hazy hills, and water that mirrors all of it */
    const VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
    const FS = [
      '#ifdef GL_FRAGMENT_PRECISION_HIGH',
      'precision highp float;',
      '#else',
      'precision mediump float;',
      '#endif',
      'uniform vec2 uRes,uPar;uniform float uPx,uT,uHor,uS,uDay,uNight,uGlow,uMist,uYear,uDry,uDayN;uniform vec3 uTop,uMid,uHorC,uTree,uFog,uSunC,uMoon,uPtr;uniform vec3 uRip[10];uniform vec4 uSun;',
      'vec2 rip(vec2 p){vec2 o=vec2(0.);for(int i=0;i<10;i++){vec3 r=uRip[i];if(r.z<0.)continue;vec2 d=p-r.xy;d.y*=2.4;float dist=length(d),rad=r.z*150.*uS,w=exp(-abs(dist-rad)/(18.*uS))*exp(-r.z*1.25);o+=d/(dist+.001)*sin((dist-rad)*.22/uS)*w;}return o;}',
      'float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}',
      'float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}',
      'float fbm(vec2 p){float a=.5,v=0.;for(int i=0;i<4;i++){v+=a*noise(p);p=p*2.03+17.;a*=.5;}return v;}',
      'float hill(float x,float b,float a,vec3 f,vec3 ph){float n=sin(x*f.x/uS+ph.x)*.6+sin(x*f.y/uS+ph.y)*.3+sin(x*f.z/uS+ph.z)*.1;return uHor-(b+a*n)*uS;}',
      'vec3 trees(vec2 p,float rg,float w,float hmin,float hmax,float seed,float soft){',
      ' float m=0.,sh=1.,dz=0.;w*=uS;float side=sign(p.x-uSun.x);',
      ' for(int r=0;r<2;r++){float xo=p.x/w+float(r)*.5+seed,c=floor(xo),l=fract(xo)-.5,rn=hash(vec2(c,seed+float(r)*7.3)),h=mix(hmin,hmax,rn)*uS,v=(rg-p.y)/h;',
      '  if(v>0.&&v<1.){float dead=smoothstep(0.,.04,uYear*1.09-.035-(p.x-l*w)/uRes.x-(rn-.5)*.05);',
      '   float tier=fract(v*(5.+3.*rn)),hw=mix((.2+.16*rn)*(1.-v)*(1.-.42*tier),(.016+.1*(1.-v)*step(.72,fract(v*9.+rn*5.)))*step(v,.9+.1*rn),step(.55,dead))+.012,e=soft/w,q=l-(hash(vec2(c,seed+3.1))-.5)*.3,k=smoothstep(hw+e,hw-e,abs(q));',
      '   if(k>m){m=k;dz=dead;sh=(.62+.3*tier+.22*clamp(.5-side*q/hw*.5,0.,1.)*uDay)*(.84+.3*noise(p*.45/uS))*(.9+.2*rn);}}}',
      ' return vec3(m,sh,dz);}',
      'vec3 tcol(float dz){vec3 rust=mix(uTree,vec3(.6,.32,.13)*(.3+.7*uDay),.8),ash=mix(uFog*.6,vec3(.34,.32,.3)*(.22+.78*uDay),.65);return mix(mix(uTree,rust,smoothstep(0.,.5,dz)),ash,smoothstep(.45,1.,dz));}',
      'vec3 above(vec2 p){',
      ' float t=clamp(p.y/uHor,0.,1.);',
      ' vec3 col=t<.62?mix(uTop,uMid,t/.62):mix(uMid,uHorC,(t-.62)/.38);',
      ' if(uNight>.05){vec2 c=floor(p/3.);float h=hash(c);if(h>.9925){float tw=.4+.6*abs(sin(uT*(.5+h*37.)+h*100.));col+=vec3(.9,.95,1.)*pow(uNight,1.6)*tw*(1.-t*.7);}}',
      ' if(uSun.z>.01){float d=distance(p,uSun.xy)/uS;col+=uSunC*uSun.z*(.5*exp(-d/38.)+.3*exp(-d/150.)+.13*exp(-d/430.));',
      '  float ang=atan(p.y-uSun.y,p.x-uSun.x);col+=uSunC*pow(noise(vec2(ang*7.,uT*.06)),3.)*exp(-d/340.)*.4*uSun.z*uDay;',
      '  col=mix(col,uSunC*1.04+.04,smoothstep(27.,24.5,d)*uSun.z);}',
      ' if(uMoon.z>.01){float d=distance(p,uMoon.xy)/uS;col+=vec3(.78,.84,1.)*uMoon.z*(.3*exp(-d/55.)+.09*exp(-d/230.));',
      '  col=mix(col,vec3(.93,.95,1.)*(.84+.16*noise((p-uMoon.xy)*.22)),smoothstep(20.,18.4,d)*uMoon.z);}',
      ' vec2 q=vec2(p.x*.0016/uS+uT*.009-uPar.x*.0004,p.y*.0078/uS);',
      ' float f=fbm(q+vec2(0.,uT*.0025));',
      ' float cov=smoothstep(.45,.77,f)*smoothstep(0.,.16,t)*(1.-smoothstep(.7,1.,t)*.8);',
      ' float lit=fbm(q+vec2(.04,-.07));',
      ' vec3 cc=mix(mix(vec3(1.),uHorC,.3+.5*uGlow),vec3(.09,.12,.21),uNight*.92)*mix(1.1,.8,smoothstep(.4,.8,lit));',
      ' col=mix(col,cc,cov*(.6*uDay+.3));',
      ' float px=uPar.x,x=p.x-px*.2,rg=hill(x,150.,34.,vec3(.0023,.0061,.015),vec3(.4,2.1,5.)),yb=uYear*1.09-.035;',
      ' vec3 tm=trees(vec2(x,p.y),rg,24.,34.,64.,1.3,3.2);float m=max(step(rg,p.y),tm.x);vec3 tc=tcol(mix(smoothstep(0.,.04,yb-x/uRes.x),tm.z,tm.x));',
      ' col=mix(col,mix(mix(tc,uFog,.78),uFog,smoothstep(rg-70.*uS,rg+40.*uS,p.y)*.6),m);',
      ' x=p.x-px*.38;rg=hill(x,112.,30.,vec3(.0031,.0074,.019),vec3(2.4,.9,3.));',
      ' tm=trees(vec2(x,p.y),rg,32.,50.,92.,4.7,2.4);m=max(step(rg,p.y),tm.x);tc=tcol(mix(smoothstep(0.,.04,yb-x/uRes.x),tm.z,tm.x));',
      ' col=mix(col,mix(mix(tc*mix(1.,tm.y,tm.x*.5),uFog,.58),uFog,smoothstep(rg-90.*uS,rg+40.*uS,p.y)*.55),m);',
      ' x=p.x-px*.58;rg=hill(x,72.,26.,vec3(.0042,.011,.027),vec3(3.2,.7,1.9));',
      ' tm=trees(vec2(x,p.y),rg,44.,74.,128.,9.1,1.7);m=max(step(rg,p.y),tm.x);tc=tcol(mix(smoothstep(0.,.04,yb-x/uRes.x),tm.z,tm.x));',
      ' col=mix(col,mix(mix(tc*mix(1.,tm.y,tm.x*.8),uFog,.38),uFog,smoothstep(rg-110.*uS,rg+40.*uS,p.y)*.5),m);',
      ' vec2 sd=p-uSun.xy;float shaft=pow(noise(vec2(atan(sd.y,sd.x)*9.,uT*.04)),2.2)*smoothstep(-.1,.9,sd.y/(260.*uS))*exp(-length(sd)/(760.*uS));',
      ' col+=uSunC*(shaft*.42+pow(noise(vec2((p.x-p.y*.6)*.007/uS,uT*.03)),2.4)*.1*smoothstep(uHor,uHor*.15,p.y))*uDay*uSun.z;',
      ' float nr=exp(-distance(p,uPtr.xy)/(140.*uS))*uPtr.z;',
      ' float mb=fbm(vec2(p.x*.0032/uS-uT*.012,p.y*.011/uS)+nr*.35)*smoothstep(uHor-230.*uS,uHor-10.*uS,p.y);',
      ' col=mix(col,uFog,mb*(.36+.4*uMist)*(1.-.75*nr));',
      ' x=p.x-px*.8;rg=hill(x,36.,18.,vec3(.0052,.014,.033),vec3(1.1,4.2,.3));',
      ' tm=trees(vec2(x,p.y),rg,60.,104.,176.,13.7,1.2);m=max(step(rg,p.y),tm.x);tc=tcol(mix(smoothstep(0.,.04,yb-x/uRes.x),tm.z,tm.x));',
      ' col=mix(col,mix(mix(tc,uFog,.17)*mix(1.,tm.y,tm.x)+uSunC*.05*uDay*uSun.z*tm.x*tm.y*(1.-tm.z),uFog,smoothstep(rg-120.*uS,rg+30.*uS,p.y)*.35),m);',
      ' x=p.x-px*1.15;float edge=smoothstep(.42,1.,abs(p.x/uRes.x-.5)*2.);',
      ' rg=hill(x,8.,8.,vec3(.0065,.017,.04),vec3(5.,1.2,2.2))-edge*40.*uS;',
      ' tm=trees(vec2(x,p.y),rg,84.,18.+edge*250.,40.+edge*430.,21.3,1.);m=max(step(rg,p.y),tm.x);tc=tcol(mix(smoothstep(0.,.04,yb-x/uRes.x),tm.z,tm.x));',
      ' col=mix(col,tc*.9*mix(.9+.25*noise(vec2(x*.09,p.y*.09)/uS),tm.y,tm.x)+uSunC*.06*uDay*uSun.z*tm.x*tm.y*(1.-tm.z),m);',
      ' return col;}',
      'void main(){',
      ' vec2 p=vec2(gl_FragCoord.x,uRes.y*uPx-gl_FragCoord.y)/uPx;vec3 col;',
      ' vec2 rr=rip(p);float ys=uRes.y+6.-(uRes.y+6.-uHor)*uDry*.97+(fbm(vec2(p.x*.01/uS,3.))-.5)*34.*uS*step(.002,uDry);',
      ' if(p.y<=uHor){col=above(p);',
      '  float cm=max(smoothstep(.36,0.,p.x/uRes.x)*smoothstep(.55,0.,p.y/uRes.y),smoothstep(.7,1.,p.x/uRes.x)*smoothstep(.46,0.,p.y/uRes.y));',
      '  float ff=fbm(p*.0105/uS+vec2(sin(uT*.13)*.09+uPar.x*.002,uT*.006));',
      '  col=mix(col,uTree*.62,smoothstep(.52,.62,ff+cm*.34)*smoothstep(.02,.4,cm)*.5);',
      ' }else if(p.y>ys){',
      '  float dm=(p.y-uHor)/(uRes.y-uHor);vec2 cp=vec2(p.x*(.5+.5/(dm+.3))*.022/uS,dm*13.+.9/(dm+.2)),ci=floor(cp),cf=fract(cp);float d1=8.,d2=8.;',
      '  for(int j=-1;j<=1;j++){for(int i=-1;i<=1;i++){vec2 o=vec2(float(i),float(j));float dd=length(o+vec2(hash(ci+o),hash(ci+o+31.7))-cf);if(dd<d1){d2=d1;d1=dd;}else if(dd<d2){d2=dd;}}}',
      '  vec3 mud=mix(vec3(.27,.23,.18),vec3(.43,.38,.3),noise(cp*2.1))*(.2+.8*uDay)+uFog*.1;',
      '  mud*=.5+.5*smoothstep(0.,.08,d2-d1);',
      '  float fr=(p.y-ys)/max(uRes.y-ys,1.);mud+=.07*uDay*smoothstep(.07,0.,abs(fract(fr*max(uDayN,1.)+.5)-.5))*step(.5,uDayN);',
      '  col=mix(mud,mud*.42,exp(-(p.y-ys)/(20.*uS)));',
      ' }else{',
      '  float d=(p.y-uHor)/(uRes.y-uHor),z=1./(d+.07);',
      '  vec2 wp=vec2(p.x*.009/uS*(.4+z*.1),d*24.+z*1.2);',
      '  float w=fbm(wp+vec2(uT*.12,-uT*.34)),w2=noise(wp*3.1+vec2(-uT*.22,-uT*.9));',
      '  float off=((w-.5)*1.7+(w2-.5)*.55)*(4.+72.*d)*uS+rr.y*28.*uS;',
      '  vec2 rp=vec2(p.x+(w2-.5)*(2.+16.*d)*uS+rr.x*12.*uS,min(uHor-(p.y-uHor)*.82-off,uHor-.5));',
      '  col=above(rp);',
      '  col=mix(col,mix(vec3(.03,.12,.14),vec3(.012,.03,.07),uNight),.2+.42*d);',
      '  float sp=pow(noise(vec2(p.x*.11,p.y*.55-uT*2.3)/uS+w*3.),7.);',
      '  col+=uSunC*sp*exp(-abs(p.x-uSun.x)/((30.+270.*d)*uS))*uSun.z*2.3;',
      '  col+=vec3(.8,.87,1.)*sp*exp(-abs(p.x-uMoon.x)/((24.+190.*d)*uS))*uMoon.z*1.4;',
      '  col+=smoothstep(.66,.86,w)*(.012+.022*uDay)*(1.-d*.4);',
      '  col+=length(rr)*(.1+.12*uDay);',
      '  col*=1.-.3*exp(-d*26.);}',
      ' col+=mix(vec3(1.,.93,.72),vec3(.82,1.,.62),uNight)*exp(-distance(p,uPtr.xy)/(80.*uS))*uPtr.z*(.05+.26*uNight);',
      ' if(uMist>.01){float m=exp(-abs(p.y-uHor)/(70.*uS))*(.55+.45*fbm(vec2(p.x*.004-uT*.02,p.y*.012)/uS));col=mix(col,vec3(1.,.97,.93),m*.55*uMist);}',
      ' vec2 uv=gl_FragCoord.xy/(uRes*uPx)-.5;col*=1.-.34*dot(uv,uv);',
      ' col+=(hash(gl_FragCoord.xy+fract(uT)*91.)-.5)*.022;',
      ' gl_FragColor=vec4(col,1.);}',
    ].join('\n');
    /* the meadow scene: sky, ocean with a headland, a clifftop plateau of windblown grass and flowers, and a lake on it */
    const FS2 = [
      '#ifdef GL_FRAGMENT_PRECISION_HIGH',
      'precision highp float;',
      '#else',
      'precision mediump float;',
      '#endif',
      'uniform vec2 uRes,uPar;uniform float uPx,uT,uHor,uS,uDay,uNight,uGlow,uMist,uYear,uDry,uDayN;uniform vec3 uTop,uMid,uHorC,uTree,uFog,uSunC,uMoon,uPtr;uniform vec3 uRip[10];uniform vec4 uSun;',
      'float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}',
      'float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}',
      'float fbm(vec2 p){float a=.5,v=0.;for(int i=0;i<4;i++){v+=a*noise(p);p=p*2.03+17.;a*=.5;}return v;}',
      'vec2 rip(vec2 p){vec2 o=vec2(0.);for(int i=0;i<10;i++){vec3 r=uRip[i];if(r.z<0.)continue;vec2 d=p-r.xy;d.y*=2.4;float dist=length(d),rad=r.z*150.*uS,w=exp(-abs(dist-rad)/(18.*uS))*exp(-r.z*1.25);o+=d/(dist+.001)*sin((dist-rad)*.22/uS)*w;}return o;}',
      'vec3 sky(vec2 p,float hy){',
      ' float t=clamp(p.y/hy,0.,1.);',
      ' vec3 col=t<.62?mix(uTop,uMid,t/.62):mix(uMid,uHorC,(t-.62)/.38);',
      ' if(uNight>.05){vec2 c=floor(p/3.);float h=hash(c);if(h>.9925){float tw=.4+.6*abs(sin(uT*(.5+h*37.)+h*100.));col+=vec3(.9,.95,1.)*pow(uNight,1.6)*tw*(1.-t*.7);}}',
      ' if(uSun.z>.01){float d=distance(p,uSun.xy)/uS;col+=uSunC*uSun.z*(.5*exp(-d/38.)+.3*exp(-d/150.)+.13*exp(-d/430.));',
      '  float ang=atan(p.y-uSun.y,p.x-uSun.x);col+=uSunC*pow(noise(vec2(ang*7.,uT*.06)),3.)*exp(-d/340.)*.4*uSun.z*uDay;',
      '  col=mix(col,uSunC*1.04+.04,smoothstep(27.,24.5,d)*uSun.z);}',
      ' if(uMoon.z>.01){float d=distance(p,uMoon.xy)/uS;col+=vec3(.78,.84,1.)*uMoon.z*(.3*exp(-d/55.)+.09*exp(-d/230.));',
      '  col=mix(col,vec3(.93,.95,1.)*(.84+.16*noise((p-uMoon.xy)*.22)),smoothstep(20.,18.4,d)*uMoon.z);}',
      ' vec2 q=vec2(p.x*.0016/uS+uT*.009-uPar.x*.0004,p.y*.0078/uS);',
      ' float f=fbm(q+vec2(0.,uT*.0025)),cov=smoothstep(.45,.77,f)*smoothstep(0.,.16,t)*(1.-smoothstep(.75,1.,t)*.7),lit=fbm(q+vec2(.04,-.07));',
      ' vec3 cc=mix(mix(vec3(1.),uHorC,.3+.5*uGlow),vec3(.09,.12,.21),uNight*.92)*mix(1.1,.8,smoothstep(.4,.8,lit));',
      ' return mix(col,cc,cov*(.62*uDay+.3));}',
      'void main(){',
      ' vec2 p=vec2(gl_FragCoord.x,uRes.y*uPx-gl_FragCoord.y)/uPx,rr=rip(p);float W=uRes.x,H=uRes.y,sea=uHor*.74,xn=p.x/W,yb=uYear*1.09-.035,rx=p.x-uPar.x*.35;vec3 col;',
      ' float rim=uHor-uS*(20.*sin(rx*.004/uS+1.)+90.*smoothstep(.38,0.,xn)*(1.+.25*noise(vec2(rx*.01/uS,2.)))+24.*smoothstep(.84,1.,xn));',
      ' if(p.y<sea){col=sky(p,sea);}',
      ' else if(p.y<rim){',
      '  float d=(p.y-sea)/(uHor-sea),z=1./(d+.04),w=fbm(vec2(p.x*.02/uS*(.3+z*.2)+uT*.05,d*30.+z*2.-uT*.5));',
      '  vec2 rp=vec2(p.x+(w-.5)*8.*uS+rr.x*8.*uS,min(sea-(p.y-sea)*.9-(w-.5)*(3.+30.*d)*uS-rr.y*10.*uS,sea-.5));',
      '  col=mix(sky(rp,sea),mix(vec3(.02,.2,.34),vec3(.01,.03,.08),uNight),.52+.26*d);',
      '  col+=smoothstep(.62,.8,w)*(.03+.09*uDay)*(.3+d)+length(rr)*.08;',
      '  float sp=pow(noise(vec2(p.x*.14,p.y*.7-uT*2.)/uS+w*3.),7.);',
      '  col+=uSunC*sp*exp(-abs(p.x-uSun.x)/((26.+200.*d)*uS))*uSun.z*2.2+vec3(.8,.87,1.)*sp*exp(-abs(p.x-uMoon.x)/((22.+150.*d)*uS))*uMoon.z*1.3;',
      '  col=mix(col,uHorC,.5*exp(-d*9.));',
      '  float qx=p.x-uPar.x*.2,pn=qx/W,base=sea+80.*uS,top=sea+(18.+12.*noise(vec2(qx*.012/uS,5.)))*uS,pt=mix(base+2.*uS,top,smoothstep(.58,.69,pn));',
      '  if(pn>.58&&p.y>pt&&p.y<base){float f=(p.y-pt)/(base-pt);',
      '   vec3 rock=mix(vec3(.44,.4,.35),vec3(.2,.18,.17),noise(vec2(qx*.06,p.y*.012)/uS)*.7+f*.3)*(.22+.78*uDay)+uHorC*.07;',
      '   col=mix(mix(rock,uHorC,.16),mix(vec3(.3,.46,.22)*(.25+.75*uDay),vec3(.04,.07,.06),uNight),smoothstep(7.*uS,2.*uS,p.y-pt));}',
      '  float surf=smoothstep(5.*uS,0.,abs(p.y-base-1.5*uS-sin(p.x*.05/uS+uT)*1.5*uS))*step(.6,pn)*(.45+.55*noise(vec2(p.x*.08/uS-uT*.6,1.)));',
      '  col=mix(col,vec3(.95)*(.25+.75*uDay)+.04,surf*.8);',
      ' }else{',
      '  float dm=(p.y-rim)/(H-rim),z=1./(dm*1.25+.07),wx=(p.x-.5*W-uPar.x*(.4+dm))*z/uS,wz=log(z)*9.,dead=smoothstep(0.,.05,yb-xn);',
      '  float wind=fbm(vec2(wx*.004-uT*.22,wz*.35+uT*.05)),blade=noise(vec2(wx*.9,wz*3.))*.5+noise(vec2(wx*.23+wind*2.,wz*1.1))*.5;',
      '  vec3 g=mix(mix(vec3(.56,.66,.34),uHorC,.22),vec3(.2,.42,.14),smoothstep(0.,.75,dm));',
      '  g=mix(g,mix(vec3(.62,.55,.33),vec3(.4,.34,.2),dm),dead);',
      '  g*=.7+.52*blade+.24*(wind-.5)+length(rr)*.4;',
      '  g*=mix(1.,.7+.42*smoothstep(.35,.65,fbm(vec2(wx*.0016+uT*.012,wz*.12))),uDay);',
      '  g=g*(.08+.92*uDay)+uSunC*.09*uGlow*uDay;g=mix(g,vec3(.015,.04,.05)+g*.6,uNight*.7);',
      '  col=g;',
      '  vec2 fc=vec2(wx/64.,wz),ci=floor(fc),cf=fract(fc);float h1=hash(ci),h2=hash(ci+7.7);',
      '  if(h1>.4&&dead<.5){float cw=64.*uS/z,ch=(dm*1.25+.07)*(H-rim)/11.25,r=max(1.1,min(cw*(.07+.07*h2),ch*.4)),dp=length((cf-vec2(.2+.6*hash(ci+1.3),.25+.5*h2))*vec2(cw,ch));',
      '   vec3 fl=h2<.3?vec3(1.,.98,.92):h2<.5?vec3(1.,.82,.2):h2<.68?vec3(.98,.5,.62):h2<.85?vec3(.64,.52,.96):vec3(.95,.25,.2);',
      '   fl=mix(fl,vec3(1.,.78,.2),smoothstep(r*.4,r*.2,dp)*step(h2,.3));',
      '   col=mix(col,fl*(.2+.8*uDay)*(1.-.5*uNight),smoothstep(r,r*.6,dp));}',
      '  col=mix(col,uHorC,.3*exp(-dm*14.));',
      '  vec2 lq=(p-vec2(.56*W-uPar.x*.45,uHor+58.*uS))/vec2(.25*W,30.*uS);float e=length(lq)+(noise(vec2(atan(lq.y,lq.x)*2.5,1.))-.5)*.16,wet=1.-uDry*.97;',
      '  if(e<1.){',
      '   if(e<wet){float lw=fbm(vec2(p.x*.02/uS+uT*.1,p.y*.15/uS-uT*.3));',
      '    vec2 rp=vec2(p.x+(lw-.5)*6.*uS+rr.x*10.*uS,min(sea-(p.y-uHor-28.*uS)*3.2-(lw-.5)*14.*uS-rr.y*16.*uS,sea-.5));',
      '    col=mix(sky(rp,sea),mix(vec3(.05,.2,.24),vec3(.01,.03,.06),uNight),.22)+length(rr)*.12;',
      '    col*=1.-.3*smoothstep(.75,1.,e/max(wet,.001));',
      '   }else{col=mix(vec3(.3,.26,.2),vec3(.45,.4,.32),noise(vec2(p.x*.09,p.y*.3)/uS))*(.2+.8*uDay)*(.6+.4*smoothstep(.42,.56,noise(vec2(p.x*.2,p.y*.7)/uS)));}',
      '   col=mix(col,col*.55,smoothstep(.93,1.,e)*.55);}',
      ' }',
      ' if(uMist>.01){float m=exp(-abs(p.y-sea)/(60.*uS))*(.55+.45*fbm(vec2(p.x*.004-uT*.02,p.y*.012)/uS));col=mix(col,vec3(1.,.97,.93),m*.45*uMist);}',
      ' col+=mix(vec3(1.,.93,.72),vec3(.82,1.,.62),uNight)*exp(-distance(p,uPtr.xy)/(80.*uS))*uPtr.z*(.05+.26*uNight);',
      ' vec2 uv=gl_FragCoord.xy/(uRes*uPx)-.5;col*=1.-.34*dot(uv,uv);',
      ' col+=(hash(gl_FragCoord.xy+fract(uT)*91.)-.5)*.022;',
      ' gl_FragColor=vec4(col,1.);}',
    ].join('\n');
    /* footage or a photo drawn through the same cursor ripples, drifting mist, depth shift and time-of-day grade */
    const FSM = [
      '#ifdef GL_FRAGMENT_PRECISION_HIGH',
      'precision highp float;',
      '#else',
      'precision mediump float;',
      '#endif',
      'uniform sampler2D uTex;uniform vec2 uRes,uTexRes,uPar;uniform float uPx,uT,uS,uNightG,uWarmG,uYear,uDry;uniform vec3 uRip[10];uniform vec3 uPtr;',
      'float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}',
      'float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}',
      'float fbm(vec2 p){float a=.5,v=0.;for(int i=0;i<4;i++){v+=a*noise(p);p=p*2.03+17.;a*=.5;}return v;}',
      'vec2 rip(vec2 p){vec2 o=vec2(0.);for(int i=0;i<10;i++){vec3 r=uRip[i];if(r.z<0.)continue;vec2 d=p-r.xy;float dist=length(d),rad=r.z*170.*uS,w=exp(-abs(dist-rad)/(20.*uS))*exp(-r.z*1.2);o+=d/(dist+.001)*sin((dist-rad)*.2/uS)*w;}return o;}',
      'void main(){',
      ' vec2 p=vec2(gl_FragCoord.x,uRes.y*uPx-gl_FragCoord.y)/uPx,rr=rip(p),uv=p/uRes;',
      ' float ra=uRes.x/uRes.y,ta=uTexRes.x/uTexRes.y;vec2 sc=ra>ta?vec2(1.,ta/ra):vec2(ra/ta,1.);',
      ' uv=(uv-.5)*sc/1.08+.5-uPar/uRes*.5+rr*.011+vec2(sin(uT*.07),cos(uT*.05))*.003;',
      ' vec3 col=texture2D(uTex,uv).rgb;',
      ' float nr=exp(-distance(p,uPtr.xy)/(140.*uS))*uPtr.z;',
      ' float mb=fbm(vec2(p.x*.003/uS-uT*.015,p.y*.008/uS)+nr*.3)*smoothstep(.2,.95,p.y/uRes.y)*.28;',
      ' col=mix(col,vec3(.86,.89,.85)*(1.-.75*uNightG),mb*(1.-.75*nr));',
      ' col=mix(col,col*vec3(.15,.2,.42),uNightG);col=mix(col,col*vec3(1.14,.9,.76)+vec3(.05,.012,0.),uWarmG);',
      ' col+=mix(vec3(1.,.93,.72),vec3(.82,1.,.62),uNightG)*nr*(.05+.22*uNightG)+length(rr)*.07;',
      ' vec2 q=gl_FragCoord.xy/(uRes*uPx)-.5;col=mix(col,vec3(dot(col,vec3(.3,.59,.11)))*vec3(.95,.97,1.),uYear*.85);col*=1.-uDry*.8*smoothstep(.22,.72,length(q)*1.15);',
      ' col*=1.-.36*dot(q,q);col+=(hash(gl_FragCoord.xy+fract(uT)*91.)-.5)*.02;',
      ' gl_FragColor=vec4(col,1.);}',
    ].join('\n');
    const SNAMES = [
      'uRes',
      'uPar',
      'uPx',
      'uT',
      'uHor',
      'uS',
      'uDay',
      'uNight',
      'uGlow',
      'uMist',
      'uTop',
      'uMid',
      'uHorC',
      'uTree',
      'uFog',
      'uSunC',
      'uMoon',
      'uSun',
      'uPtr',
      'uRip[0]',
      'uYear',
      'uDry',
      'uDayN',
    ];
    let scene = 'forest',
      progS2 = null,
      U2 = {};
    let progS = null,
      progM = null,
      UM = {},
      tex = null,
      mediaEl = null,
      mediaFail = false,
      mediaDirty = true,
      gN = 0,
      gW = 0,
      gNT = 0,
      gWT = 0;
    const uni = (pr, names) => {
      const o = {};
      names.forEach((n) => {
        o[n] = gl.getUniformLocation(pr, n);
      });
      return o;
    };
    function mk(fs) {
      const shd = (type, src) => {
        const o = gl.createShader(type);
        gl.shaderSource(o, src);
        gl.compileShader(o);
        if (!gl.getShaderParameter(o, gl.COMPILE_STATUS))
          throw new Error(gl.getShaderInfoLog(o) || 'compile');
        return o;
      };
      const pr = gl.createProgram();
      gl.attachShader(pr, shd(gl.VERTEX_SHADER, VS));
      gl.attachShader(pr, shd(gl.FRAGMENT_SHADER, fs));
      gl.bindAttribLocation(pr, 0, 'a');
      gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr) || 'link');
      return pr;
    }
    function initGL() {
      try {
        gl = glc.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
        if (!gl) throw new Error('no webgl');
        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        progS = mk(FS);
        Object.assign(
          U,
          uni(progS, [
            'uRes',
            'uPar',
            'uPx',
            'uT',
            'uHor',
            'uS',
            'uDay',
            'uNight',
            'uGlow',
            'uMist',
            'uTop',
            'uMid',
            'uHorC',
            'uTree',
            'uFog',
            'uSunC',
            'uMoon',
            'uSun',
            'uPtr',
            'uRip[0]',
            'uYear',
            'uDry',
            'uDayN',
          ])
        );
        try {
          progS2 = mk(FS2);
          U2 = uni(progS2, SNAMES);
        } catch (e) {
          console.warn('Meadow scene unavailable, keeping the forest.', e);
          progS2 = null;
        }
        try {
          progM = mk(FSM);
          UM = uni(progM, [
            'uTex',
            'uRes',
            'uTexRes',
            'uPar',
            'uPx',
            'uT',
            'uS',
            'uNightG',
            'uWarmG',
            'uPtr',
            'uRip[0]',
            'uYear',
            'uDry',
          ]);
          tex = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          mediaDirty = true;
        } catch (e) {
          console.warn('Interactive footage unavailable, showing it plainly.', e);
          progM = null;
        }
      } catch (e) {
        console.warn('Shader wallpaper unavailable, using the simple scene.', e);
        gl = null;
        glc.style.display = 'none';
      }
    }
    const v3 = (u, c) => gl.uniform3f(u, c[0] / 255, c[1] / 255, c[2] / 255);
    const rips = [],
      ripBuf = new Float32Array(30),
      ptr = { x: -999, y: -999, a: 0, lx: -999, ly: -999, lt: 0, on: false, seen: 0 };
    function addRip(x, y, now) {
      rips.push({ x: x, y: y, t: now });
      if (rips.length > 10) rips.shift();
    }
    function fillRips(now) {
      for (let i = 0; i < 10; i++) {
        const r = rips[i],
          age = r ? (now - r.t) / 1000 : -1;
        ripBuf[i * 3] = r ? r.x : 0;
        ripBuf[i * 3 + 1] = r ? r.y : 0;
        ripBuf[i * 3 + 2] = r && age >= 0 && age < 3.4 ? age : -1;
      }
    }
    function drawGL(st) {
      const md = scene === 'meadow' && progS2,
        u = md ? U2 : U;
      gl.useProgram(md ? progS2 : progS);
      gl.viewport(0, 0, glc.width, glc.height);
      gl.uniform2f(u.uRes, W, H);
      gl.uniform2f(u.uPar, par, parY);
      gl.uniform1f(u.uPx, glc.width / W);
      gl.uniform1f(u.uT, T % 3600);
      gl.uniform1f(u.uHor, hor);
      gl.uniform1f(u.uS, s);
      gl.uniform1f(u.uDay, st.day);
      gl.uniform1f(u.uNight, st.night);
      gl.uniform1f(u.uGlow, st.glow);
      gl.uniform1f(u.uMist, st.mist);
      v3(u.uTop, st.k.top);
      v3(u.uMid, st.k.mid);
      v3(u.uHorC, st.k.hor);
      v3(u.uTree, st.tree);
      v3(u.uFog, st.fog);
      v3(u.uSunC, st.core);
      gl.uniform4f(u.uSun, st.sx, st.sy, st.sun, st.el);
      gl.uniform3f(u.uMoon, st.mx, st.my, st.moon);
      gl.uniform3f(u.uPtr, ptr.x, ptr.y, ptr.a);
      gl.uniform3fv(u['uRip[0]'], ripBuf);
      gl.uniform1f(u.uYear, omen.on ? omen.y : 0);
      gl.uniform1f(u.uDry, omen.on ? omen.m : 0);
      gl.uniform1f(u.uDayN, omen.on ? omen.n : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    function drawMedia() {
      const isVid = mediaEl.tagName === 'VIDEO',
        tw = isVid ? mediaEl.videoWidth : mediaEl.naturalWidth,
        th = isVid ? mediaEl.videoHeight : mediaEl.naturalHeight;
      if (!tw || !th) return false;
      gl.useProgram(progM);
      gl.viewport(0, 0, glc.width, glc.height);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      if (isVid || mediaDirty) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mediaEl);
        mediaDirty = false;
      }
      gl.uniform1i(UM.uTex, 0);
      gl.uniform2f(UM.uRes, W, H);
      gl.uniform2f(UM.uTexRes, tw, th);
      gl.uniform2f(UM.uPar, par, parY);
      gl.uniform1f(UM.uPx, glc.width / W);
      gl.uniform1f(UM.uT, T % 3600);
      gl.uniform1f(UM.uS, s);
      gl.uniform1f(UM.uNightG, gN);
      gl.uniform1f(UM.uWarmG, gW);
      gl.uniform3f(UM.uPtr, ptr.x, ptr.y, ptr.a);
      gl.uniform3fv(UM['uRip[0]'], ripBuf);
      gl.uniform1f(UM.uYear, omen.on ? omen.y : 0);
      gl.uniform1f(UM.uDry, omen.on ? omen.m : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return true;
    }
    /* a plain 2D backdrop for browsers without WebGL */
    function drawBack2D(st) {
      const k = st.k;
      let gr = g.createLinearGradient(0, 0, 0, hor);
      gr.addColorStop(0, css(k.top));
      gr.addColorStop(0.62, css(k.mid));
      gr.addColorStop(1, css(k.hor));
      g.fillStyle = gr;
      g.fillRect(0, 0, W, hor + 2);
      if (st.sun > 0.01) {
        g.fillStyle = css(st.core, st.sun);
        g.beginPath();
        g.arc(st.sx, st.sy, 26 * s, 0, 6.29);
        g.fill();
      }
      if (st.moon > 0.01) {
        g.fillStyle = 'rgba(236,241,255,' + st.moon + ')';
        g.beginPath();
        g.arc(st.mx, st.my, 19 * s, 0, 6.29);
        g.fill();
      }
      [st.c0, st.c1, st.c2].forEach((c, i) => {
        g.beginPath();
        g.moveTo(0, hor + 2);
        for (let x = 0; x <= W + 8; x += 8) g.lineTo(x, hy(i, x));
        g.lineTo(W, hor + 2);
        g.closePath();
        g.fillStyle = css(c);
        g.fill();
      });
      const dk = [6, 22, 26];
      gr = g.createLinearGradient(0, hor, 0, H);
      gr.addColorStop(0, css(mix(k.hor, dk, 0.25)));
      gr.addColorStop(0.4, css(mix(k.mid, dk, 0.36)));
      gr.addColorStop(1, css(mix(k.top, dk, 0.55)));
      g.fillStyle = gr;
      g.fillRect(0, hor, W, H - hor);
    }

    /* live details */
    const LC = ['#9fcf6a', '#c7dd6b', '#e8c95a', '#7fbf7a', '#f0a94e', '#b6e08a', '#e58a5a'].map(hex);
    const leaves = [],
      flies = [],
      reeds = [],
      pollen = [],
      bursts = [],
      rings = [];
    const newLeaf = (x) => ({
      x: x == null ? R() : x,
      y: R(),
      z: 0.45 + Math.pow(R(), 2) * 1.5,
      r: R() * 6.28,
      vr: (R() - 0.5) * 2.4,
      vx: 0.022 + R() * 0.05,
      vy: 0.008 + R() * 0.03,
      p: R() * 6.28,
      c: LC[(R() * LC.length) | 0],
    });
    for (let i = 0; i < 34; i++) leaves.push(newLeaf());
    for (let i = 0; i < 56; i++)
      flies.push({
        x: R(),
        y: 0.42 + R() * 0.56,
        p: R() * 6.28,
        q: R() * 6.28,
        sp: 0.3 + R() * 0.7,
        r: 1 + R() * 1.4,
        ox: 0,
        oy: 0,
      });
    const rocks = [];
    for (let i = 0; i < 9; i++) {
      const left = i % 2 === 0;
      rocks.push({
        x: left ? 0.1 + R() * 0.24 : 0.66 + R() * 0.24,
        w: 22 + R() * 38,
        k: 0.5 + R() * 0.2,
        m: R(),
      });
    }
    const push = (o, r, f) => {
      if (ptr.a < 0.05) return;
      const dx = o.x * W - ptr.x,
        dy = o.y * H - ptr.y,
        dd = Math.hypot(dx, dy);
      if (dd < r) {
        const k = (1 - dd / r) * f * ptr.a;
        o.x += ((dx / (dd + 1)) * k) / W;
        o.y += ((dy / (dd + 1)) * k) / H;
        if (o.r != null) o.r += k * 0.03;
      }
    };
    for (let i = 0; i < 26; i++) {
      const left = i % 2 === 0;
      reeds.push({
        x: left ? 0.08 + R() * 0.14 : 0.78 + R() * 0.14,
        h: 50 + R() * 150,
        p: R() * 6.28,
        w: 1.4 + R() * 2,
        head: R() < 0.35,
      });
    }
    for (let i = 0; i < 50; i++)
      pollen.push({ x: R(), y: R(), z: 0.4 + R(), p: R() * 6.28, sp: 0.2 + R() * 0.6 });
    const ferns = [];
    for (let i = 0; i < 12; i++) {
      const left = i % 2 === 0;
      ferns.push({
        x: left ? -0.01 + R() * 0.1 : 0.91 + R() * 0.1,
        len: 120 + R() * 150,
        ang: left ? -1.75 + R() * 0.75 : -1.39 - R() * 0.75,
        curl: (left ? 1 : -1) * (0.02 + R() * 0.03),
        p: R() * 6.28,
      });
    }
    function frond(x, y, len, ang, curl, col) {
      let px = x,
        py = y,
        a = ang;
      const n = 16,
        seg = len / n,
        pts = [];
      g.fillStyle = col;
      g.strokeStyle = col;
      g.lineWidth = 1.3 * s;
      g.beginPath();
      g.moveTo(x, y);
      for (let i = 0; i < n; i++) {
        a += curl;
        px += Math.cos(a) * seg;
        py += Math.sin(a) * seg;
        pts.push([px, py, a]);
        g.lineTo(px, py);
      }
      g.stroke();
      pts.forEach((q, i) => {
        const u = i / n,
          l = len * 0.2 * (1 - u * 0.85) * (u < 0.12 ? u / 0.12 : 1);
        for (const sd of [-1, 1]) {
          const b = q[2] + sd * 1.15;
          g.beginPath();
          g.ellipse(
            q[0] + Math.cos(b) * l * 0.5,
            q[1] + Math.sin(b) * l * 0.5,
            l * 0.5,
            l * 0.16,
            b,
            0,
            6.29
          );
          g.fill();
        }
      });
    }
    function leafShape(x, y, z, rot, flip, col, a) {
      g.save();
      g.translate(x, y);
      g.rotate(rot);
      g.scale(1, flip);
      g.fillStyle = css(col, a);
      g.beginPath();
      g.moveTo(0, -z);
      g.quadraticCurveTo(z * 0.85, 0, 0, z);
      g.quadraticCurveTo(-z * 0.85, 0, 0, -z);
      g.fill();
      g.strokeStyle = 'rgba(40,70,30,' + 0.5 * a + ')';
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(0, -z);
      g.lineTo(0, z);
      g.stroke();
      g.restore();
    }
    const blades = [],
      blooms = [],
      PC = ['#ffffff', '#ffd84a', '#f58aa6', '#a98bf5', '#ef5340', '#fff3d6'].map(hex);
    for (let i = 0; i < 120; i++)
      blades.push({ x: R(), h: 30 + R() * 112, p: R() * 6.28, w: 1 + R() * 1.6, c: R() });
    for (let i = 0; i < 40; i++)
      blooms.push({
        x: R(),
        h: 44 + R() * 124,
        p: R() * 6.28,
        c: PC[(R() * 5) | 0],
        n: 5 + ((R() * 4) | 0),
        r: 5 + R() * 8,
        b: 0,
      });
    const lakeRing = (wet) => {
      const a = R() * 6.28,
        q = Math.sqrt(R()) * 0.8 * wet;
      return {
        px: 0.56 * W + Math.cos(a) * q * 0.25 * W,
        py: hor + 58 * s + Math.sin(a) * q * 30 * s,
        d: 0,
        k: 0.2,
        age: 0,
      };
    };
    function meadowFront(st, wind) {
      const night = st.night,
        yq = omen.on ? omen.y * 1.09 - 0.035 : -1;
      g.lineCap = 'round';
      blades.forEach((b) => {
        const x = b.x * W + par * 2,
          dead = b.x < yq,
          dx = x - ptr.x,
          dd = Math.hypot(dx, H - b.h * s * 0.6 - ptr.y),
          push = ptr.a > 0.05 && dd < 130 ? (1 - dd / 130) * (dx < 0 ? -1 : 1) * 26 * ptr.a : 0;
        const sw =
            (Math.sin(T * 1.1 + b.p) * 7 + Math.sin(T * 2.3 + b.p * 2) * 3) * s * (0.5 + wind * 0.5) +
            push * s,
          ty = H - b.h * s * (dead ? 0.7 : 1);
        g.strokeStyle = css(
          mix(
            dead ? mix([150, 128, 70], [98, 82, 48], b.c) : mix([54, 112, 44], [108, 150, 62], b.c),
            [4, 10, 8],
            night * 0.9
          ),
          0.95
        );
        g.lineWidth = b.w * s;
        g.beginPath();
        g.moveTo(x, H + 4);
        g.quadraticCurveTo(x + sw * 0.25, H - b.h * s * 0.55, x + sw, ty);
        g.stroke();
      });
      blooms.forEach((f) => {
        const x = f.x * W + par * 2.2,
          dead = f.x < yq,
          dx = x - ptr.x,
          dd = Math.hypot(dx, H - f.h * s - ptr.y),
          push = ptr.a > 0.05 && dd < 160 ? (1 - dd / 160) * (dx < 0 ? -1 : 1) * 36 * ptr.a : 0;
        f.b += (push - f.b) * 0.12;
        const sw =
            (Math.sin(T * 0.9 + f.p) * 8 + Math.sin(T * 2 + f.p) * 3) * s * (0.5 + wind * 0.5) + f.b * s,
          tx = x + sw,
          ty = H - f.h * s * (dead ? 0.62 : 1);
        g.strokeStyle = css(mix(dead ? [120, 100, 56] : [60, 120, 48], [4, 10, 8], night * 0.9), 0.95);
        g.lineWidth = 1.6 * s;
        g.beginPath();
        g.moveTo(x, H + 4);
        g.quadraticCurveTo(x + sw * 0.2, H - f.h * s * 0.5, tx, ty);
        g.stroke();
        if (dead) {
          g.fillStyle = css(mix([110, 84, 50], [6, 8, 8], night * 0.9));
          g.beginPath();
          g.arc(tx + 2 * s, ty + 4 * s, f.r * 0.45 * s, 0, 6.29);
          g.fill();
          return;
        }
        const r = f.r * s;
        g.fillStyle = css(mix(f.c, [20, 26, 40], night * 0.72));
        for (let k = 0; k < f.n; k++) {
          const a = (k / f.n) * 6.283 + sw * 0.01;
          g.beginPath();
          g.ellipse(tx + Math.cos(a) * r * 0.62, ty + Math.sin(a) * r * 0.62, r * 0.5, r * 0.3, a, 0, 6.29);
          g.fill();
        }
        g.fillStyle = css(mix([255, 196, 40], [40, 36, 20], night * 0.7));
        g.beginPath();
        g.arc(tx, ty, r * 0.34, 0, 6.29);
        g.fill();
      });
    }
    function watcher(st) {
      const u = omen.w,
        sc = (0.1 + 1.9 * Math.pow(u, 2.2)) * s,
        base = hor + (0.03 + 1.6 * Math.pow(u, 1.5)) * (H - hor),
        x = W * (0.63 - 0.13 * u) + par * (0.6 + u) + Math.sin(T * 0.35) * 2.5 * sc,
        a = 0.42 + 0.55 * u;
      const ink = css(mix([16, 22, 24], [2, 4, 6], st.night), a),
        ln = (x0, y0, x1, y1) => {
          g.beginPath();
          g.moveTo(x0 * sc, y0 * sc);
          g.lineTo(x1 * sc, y1 * sc);
          g.stroke();
        };
      const tilt = Math.max(-0.4, Math.min(0.4, (ptr.x - x) / 420)) * ptr.a + Math.sin(T * 0.23) * 0.05,
        br = Math.sin(T * 0.9) * 1.2;
      g.save();
      g.translate(x, base);
      g.fillStyle = ink;
      g.strokeStyle = ink;
      g.lineCap = 'round';
      g.lineWidth = 5.5 * sc;
      ln(-6, 0, -5, -64);
      ln(6, 0, 5, -64);
      g.beginPath();
      g.moveTo(-9 * sc, -60 * sc);
      g.lineTo(9 * sc, -60 * sc);
      g.lineTo(13.5 * sc, (-119 + br) * sc);
      g.lineTo(-13.5 * sc, (-119 + br) * sc);
      g.closePath();
      g.fill();
      g.lineWidth = 4 * sc;
      ln(-13, -116 + br, -20, -38);
      ln(13, -116 + br, 20, -38);
      g.lineWidth = 5 * sc;
      ln(0, -118 + br, tilt * 10, -128 + br);
      g.beginPath();
      g.ellipse(tilt * 16 * sc, (-136 + br) * sc, 8 * sc, 11 * sc, tilt, 0, 6.29);
      g.fill();
      const ex = Math.max(-1.5, Math.min(1.5, (ptr.x - x) / 260)) * ptr.a,
        ey = Math.max(-1, Math.min(1, (ptr.y - (base - 136 * sc)) / 260)) * ptr.a,
        ea = (0.5 + 0.5 * u) * (0.75 + 0.25 * Math.sin(T * 2.7));
      g.shadowColor = 'rgba(232,240,200,' + ea + ')';
      g.shadowBlur = 7 * sc;
      g.fillStyle = 'rgba(238,243,214,' + ea + ')';
      for (const sd of [-1, 1]) {
        g.beginPath();
        g.arc((tilt * 16 + sd * 3.1 + ex) * sc, (-137 + br + ey) * sc, Math.max(0.7, 1.25 * sc), 0, 6.29);
        g.fill();
      }
      g.restore();
      if (scene !== 'meadow' && base < H && base > hor && (base - hor) / (H - hor) < 1 - omen.m * 0.97) {
        nextWake -= 0.033;
        if (nextWake <= 0) {
          rings.push({ x: (x - par) / W, d: (base - hor) / (H - hor), age: 0 });
          nextWake = 1.4;
        }
      }
    }
    function drawFront(t, st, dt, overVideo) {
      const day = st.day,
        night = st.night,
        motion = !reduce.matches,
        few = calm ? 0.5 : 1;
      const wind = (1 + 0.5 * Math.sin(T * 0.17) + 0.3 * Math.sin(T * 0.41 + 1)) * (1 + 3.2 * gust);
      if (!overVideo) {
        const wet = omen.on ? 1 - omen.m * 0.97 : 1;
        /* rings on the water */
        if (motion) {
          nextRing -= dt;
          if (nextRing <= 0) {
            rings.push(scene === 'meadow' ? lakeRing(wet) : { x: R(), d: (0.06 + R() * 0.85) * wet, age: 0 });
            nextRing = (1.2 + R() * 3) / few;
          }
          g.lineWidth = 1;
          for (let i = rings.length - 1; i >= 0; i--) {
            const r = rings[i];
            r.age += dt;
            if (r.age > 2.8 || r.d > wet) {
              rings.splice(i, 1);
              continue;
            }
            const y = r.py != null ? r.py : hor + r.d * (H - hor),
              a = (1 - r.age / 2.8) * (0.18 + 0.3 * day);
            for (let j = 0; j < 2; j++) {
              const rx = (5 + (r.age - j * 0.45) * 34) * (r.k || 0.35 + r.d) * s;
              if (rx <= 0) continue;
              g.strokeStyle = 'rgba(255,255,255,' + a * (j ? 0.6 : 1) + ')';
              g.beginPath();
              g.ellipse(r.px != null ? r.px - par * 0.45 : r.x * W + par, y, rx, rx * 0.2, 0, 0, 6.29);
              g.stroke();
            }
          }
        }
        /* a shooting star now and then */
        if (motion && night > 0.8) {
          nextStar -= dt;
          if (nextStar <= 0 && !star) {
            star = { x: (0.1 + R() * 0.7) * W, y: (0.04 + R() * 0.3) * hor, age: 0 };
            nextStar = 18 + R() * 40;
          }
          if (star) {
            star.age += dt;
            const u = star.age / 0.9;
            if (u >= 1) star = null;
            else {
              const hx = star.x + u * W * 0.22,
                hyy = star.y + u * H * 0.09,
                gr = g.createLinearGradient(hx - W * 0.08, hyy - H * 0.033, hx, hyy);
              gr.addColorStop(0, 'rgba(255,255,255,0)');
              gr.addColorStop(1, 'rgba(255,255,255,' + (1 - u) + ')');
              g.strokeStyle = gr;
              g.lineWidth = 1.6 * s;
              g.beginPath();
              g.moveTo(hx - W * 0.08, hyy - H * 0.033);
              g.lineTo(hx, hyy);
              g.stroke();
            }
          }
        }
        /* a flock crossing the sky */
        if (motion && day > 0.25) {
          nextFlock -= dt;
          if (nextFlock <= 0 && !flock) {
            const dir = R() < 0.5 ? 1 : -1;
            flock = {
              x: dir > 0 ? -0.12 : 1.12,
              y: 0.1 + R() * 0.26,
              v: (0.03 + R() * 0.025) * dir,
              n: 4 + ((R() * 5) | 0),
            };
            nextFlock = (14 + R() * 26) / (st.glow > 0.2 ? 2.5 : 1);
          }
          if (flock) {
            flock.x += flock.v * dt;
            if (flock.x < -0.2 || flock.x > 1.2) flock = null;
            else {
              g.strokeStyle = css(mix([30, 40, 50], [10, 14, 24], night), 0.75 * Math.min(1, day * 2));
              g.lineWidth = 1.5 * s;
              g.lineCap = 'round';
              for (let j = 0; j < flock.n; j++) {
                const side = j % 2 ? 1 : -1,
                  rank = Math.ceil(j / 2),
                  x = flock.x * W - Math.sign(flock.v) * rank * 20 * s,
                  y = flock.y * H + side * rank * 10 * s + Math.sin(T * 0.8 + j) * 4,
                  f = Math.sin(T * 7 + j * 1.7) * 5 * s;
                g.beginPath();
                g.moveTo(x - 8 * s, y - f);
                g.quadraticCurveTo(x - 3 * s, y - 2 * s, x, y);
                g.quadraticCurveTo(x + 3 * s, y - 2 * s, x + 8 * s, y - f);
                g.stroke();
              }
            }
          }
        }
        if (omen.on && motion) watcher(st);
        /* reeds and cattails in the near bank */
        if (scene !== 'meadow') {
          const rc = mix(hex('#173a2a'), hex('#040a09'), night);
          g.strokeStyle = css(rc, 0.94);
          g.fillStyle = css(mix(hex('#3a2a1c'), hex('#060807'), night), 0.95);
          g.lineCap = 'round';
          reeds.forEach((r) => {
            const x = r.x * W + par * 1.7,
              sw =
                (Math.sin(T * 0.8 + r.p) * 9 + Math.sin(T * 2.1 + r.p * 2) * 3 * gust) *
                s *
                (0.5 + wind * 0.5),
              tx = x + sw,
              ty = H - r.h * s;
            g.lineWidth = r.w * s;
            g.beginPath();
            g.moveTo(x, H + 4);
            g.quadraticCurveTo(x + sw * 0.3, H - r.h * s * 0.6, tx, ty);
            g.stroke();
            if (r.head) {
              g.beginPath();
              g.ellipse(tx - sw * 0.04, ty + 9 * s, 2.6 * s, 9 * s, sw * 0.012, 0, 6.29);
              g.fill();
            }
          });
          /* mossy stones on the near shore */
          rocks.forEach((r) => {
            const x = r.x * W + par * 1.6,
              w = r.w * s,
              h = w * r.k,
              y = H - h * 0.32;
            let gr = g.createLinearGradient(0, y - h, 0, y + h);
            gr.addColorStop(0, css(mix([150, 156, 146], [22, 28, 30], night)));
            gr.addColorStop(1, css(mix([52, 58, 54], [6, 9, 10], night)));
            g.fillStyle = gr;
            g.beginPath();
            g.ellipse(x, y, w, h, 0, 0, 6.29);
            g.fill();
            g.fillStyle = css(
              mix(mix([56, 92, 50], [98, 88, 62], omen.on ? omen.y * omen.y : 0), [10, 20, 12], night),
              0.94
            );
            g.beginPath();
            g.ellipse(x - w * 0.12, y - h * 0.62, w * (0.5 + r.m * 0.3), h * 0.36, -0.12, 0, 6.29);
            g.fill();
            g.fillStyle = css(
              mix(mix([84, 122, 64], [120, 108, 78], omen.on ? omen.y * omen.y : 0), [14, 26, 16], night),
              0.7
            );
            g.beginPath();
            g.ellipse(x - w * 0.2, y - h * 0.74, w * 0.3, h * 0.16, -0.12, 0, 6.29);
            g.fill();
          });
          /* ferns leaning in from the corners */
          const wilt = omen.on ? omen.y * omen.y : 0,
            fc = css(mix(mix([34, 76, 48], [96, 84, 56], wilt), [5, 12, 10], night), 0.97);
          ferns.forEach((f) =>
            frond(
              f.x * W + par * 2,
              H + 12,
              f.len * s,
              f.ang + Math.sin(T * 0.7 + f.p) * 0.045 * (0.5 + wind * 0.5),
              f.curl,
              fc
            )
          );
        } else meadowFront(st, wind);
      }
      if (overVideo && omen.on && motion) watcher(st);
      /* pollen in the light */
      const la = ss(6.2, 8, t) * (1 - ss(16.6, 18.3, t));
      if (la > 0.02 && motion) {
        const n = Math.round(pollen.length * few);
        for (let i = 0; i < n; i++) {
          const o = pollen[i];
          push(o, 130, 150 * dt);
          o.x += (0.006 + 0.01 * o.z) * wind * dt;
          o.y += Math.sin(T * o.sp + o.p) * 0.004 * dt - 0.002 * dt;
          if (o.x > 1.03) o.x = -0.03;
          if (o.y < -0.03) o.y = 1.03;
          g.fillStyle =
            'rgba(255,248,214,' + la * (0.18 + 0.4 * Math.abs(Math.sin(T * o.sp * 1.7 + o.p))) + ')';
          g.beginPath();
          g.arc(o.x * W + par * o.z, o.y * H, (0.8 + o.z * 1.3) * s, 0, 6.29);
          g.fill();
        }
      }
      /* leaves riding the wind */
      if (motion) {
        if (la > 0.02) {
          const n = Math.round(leaves.length * few);
          for (let i = 0; i < n; i++) {
            const o = leaves[i];
            push(o, 170, 320 * dt);
            o.x += o.vx * o.z * wind * dt;
            o.y += (o.vy + Math.sin(T * 0.9 + o.p) * 0.012) * dt;
            o.r += o.vr * dt * (0.5 + wind * 0.5);
            if (o.x > 1.06) {
              leaves[i] = newLeaf(-0.06);
              continue;
            }
            if (o.y > 1.06) {
              o.y = -0.06;
              o.x = R();
            }
            leafShape(
              o.x * W + par * o.z * 1.4,
              o.y * H,
              7.5 * o.z * s,
              o.r,
              0.5 + 0.5 * Math.sin(T * 1.5 + o.p),
              omen.on
                ? mix(scene === 'meadow' ? PC[i % PC.length] : o.c, [118, 108, 98], omen.y * omen.y)
                : scene === 'meadow'
                  ? PC[i % PC.length]
                  : o.c,
              (o.z > 1.4 ? 0.6 : 0.88) * la
            );
          }
        }
        for (let i = bursts.length - 1; i >= 0; i--) {
          const o = bursts[i];
          o.x += o.vx * dt;
          o.y += (o.vy + Math.sin(T * 2 + o.p) * 0.03) * dt;
          o.r += o.vr * dt;
          o.life -= dt;
          if (o.x > 1.1 || o.life <= 0) {
            bursts.splice(i, 1);
            continue;
          }
          if (o.spark) {
            const b = 0.5 + 0.5 * Math.sin(T * 6 + o.p);
            g.fillStyle = 'rgba(226,255,150,' + 0.2 * b + ')';
            g.beginPath();
            g.arc(o.x * W, o.y * H, o.z * 7 * s, 0, 6.29);
            g.fill();
            g.fillStyle = 'rgba(255,246,190,' + (0.5 + 0.5 * b) + ')';
            g.beginPath();
            g.arc(o.x * W, o.y * H, o.z * 1.6 * s, 0, 6.29);
            g.fill();
          } else
            leafShape(
              o.x * W,
              o.y * H,
              8 * o.z * s,
              o.r,
              0.5 + 0.5 * Math.sin(T * 2.2 + o.p),
              o.c,
              0.92 * Math.min(1, o.life)
            );
        }
      }
      /* fireflies after dusk */
      const fa = t > 12 ? ss(18.7, 20.2, t) : 1 - ss(4.4, 5.9, t);
      if (fa > 0.02) {
        const n = Math.round(flies.length * few);
        for (let i = 0; i < n; i++) {
          const o = flies[i],
            bx = (o.x + Math.sin(T * 0.11 * o.sp + o.p) * 0.05) * W + par * 1.2,
            by = (o.y + Math.cos(T * 0.13 * o.sp + o.q) * 0.035) * H,
            dd = Math.hypot(ptr.x - bx, ptr.y - by),
            pull = ptr.a > 0.05 && dd < 320 ? (1 - dd / 320) * 0.7 * ptr.a : 0;
          o.ox += ((ptr.x - bx) * pull + Math.sin(T * 1.3 + o.p) * 26 * pull - o.ox) * Math.min(1, dt * 1.4);
          o.oy += ((ptr.y - by) * pull + Math.cos(T * 1.1 + o.q) * 26 * pull - o.oy) * Math.min(1, dt * 1.4);
          const x = bx + o.ox,
            y = by + o.oy,
            b = fa * (0.25 + 0.75 * Math.pow(Math.abs(Math.sin(T * o.sp + o.q)), 3));
          g.fillStyle = 'rgba(226,255,150,' + 0.16 * b + ')';
          g.beginPath();
          g.arc(x, y, o.r * 5 * s, 0, 6.29);
          g.fill();
          g.fillStyle = 'rgba(255,246,190,' + b + ')';
          g.beginPath();
          g.arc(x, y, o.r * s, 0, 6.29);
          g.fill();
        }
      }
    }
    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      W = innerWidth;
      H = innerHeight;
      fx.width = Math.round(W * dpr);
      fx.height = Math.round(H * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      glScale = (W < 800 ? Math.min(window.devicePixelRatio || 1, 1.4) : 0.85) * (calm ? 0.7 : 1);
      glc.width = Math.max(2, Math.round(W * glScale));
      glc.height = Math.max(2, Math.round(H * glScale));
      s = Math.min(1.3, Math.max(0.6, H / 800));
      hor = H * 0.6;
      last = 0;
    }
    function frame(now) {
      requestAnimationFrame(frame);
      if (document.hidden || !W) return;
      const gap = reduce.matches ? 20000 : calm ? 66 : 33;
      if (last && now - last < gap) return;
      const dt = last ? Math.min(0.12, (now - last) / 1000) : 0;
      last = now;
      if (!reduce.matches) T += dt;
      par += (parT - par) * Math.min(1, dt * 2.5);
      parY += (parYT - parY) * Math.min(1, dt * 2.5);
      gust = Math.max(0, gust - dt / 4.5);
      ptr.a += ((ptr.on && now - ptr.seen < 5000 ? 1 : 0) - ptr.a) * Math.min(1, dt * 3);
      gN += (gNT - gN) * Math.min(1, dt * 0.8);
      gW += (gWT - gW) * Math.min(1, dt * 0.8);
      fillRips(now);
      const d = new Date(),
        t = override == null ? d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600 : override,
        st = state(t);
      if (onDay) onDay(st.day);
      let drew = false;
      if (gl && mediaEl && progM && !mediaFail) {
        try {
          drew = drawMedia();
        } catch (e) {
          mediaFail = true;
          glc.style.zIndex = '0';
          console.warn('Footage is shown without cursor effects.', e);
        }
      }
      if (gl && !drew && !(video && mediaFail && now - videoSince > 2200)) drawGL(st);
      g.clearRect(0, 0, W, H);
      if (!gl && !video) drawBack2D(st);
      drawFront(t, st, dt, video);
    }
    function burstAt(x, y, st) {
      const sparks = st.day < 0.4;
      for (let i = 0; i < 18; i++) {
        const a = R() * 6.28,
          v = 0.05 + R() * 0.16;
        bursts.push({
          x: x / W,
          y: y / H,
          vx: Math.cos(a) * v + 0.03,
          vy: (Math.sin(a) * v * W) / H,
          z: 0.5 + R() * 0.9,
          r: R() * 6.28,
          vr: (R() - 0.5) * 8,
          p: R() * 6.28,
          c: LC[(R() * LC.length) | 0],
          spark: sparks,
          life: 2.2 + R() * 1.6,
        });
      }
    }
    addEventListener('resize', resize);
    addEventListener(
      'pointermove',
      (e) => {
        const now = performance.now();
        ptr.x = e.clientX;
        ptr.y = e.clientY;
        ptr.on = true;
        ptr.seen = now;
        if (e.pointerType === 'mouse') {
          parT = (e.clientX / W - 0.5) * -46;
          parYT = (e.clientY / H - 0.5) * -14;
        }
        if (Math.hypot(e.clientX - ptr.lx, e.clientY - ptr.ly) > 46 && now - ptr.lt > 110) {
          addRip(e.clientX, e.clientY, now);
          ptr.lx = e.clientX;
          ptr.ly = e.clientY;
          ptr.lt = now;
        }
      },
      { passive: true }
    );
    addEventListener(
      'pointerout',
      (e) => {
        if (!e.relatedTarget) ptr.on = false;
      },
      { passive: true }
    );
    addEventListener(
      'pointerdown',
      (e) => {
        const now = performance.now();
        ptr.x = e.clientX;
        ptr.y = e.clientY;
        ptr.on = true;
        ptr.seen = now;
        if (
          reduce.matches ||
          (e.target.closest &&
            e.target.closest('button,a,input,select,label,.panel,.hcard,.sheet-wrap,.pill-nav,.saver'))
        )
          return;
        addRip(e.clientX, e.clientY, now);
        addRip(e.clientX, e.clientY, now - 420);
        const d = new Date();
        burstAt(
          e.clientX,
          e.clientY,
          state(override == null ? d.getHours() + d.getMinutes() / 60 : override)
        );
        gust = Math.max(gust, 0.35);
      },
      { passive: true }
    );
    glc.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      gl = null;
    });
    glc.addEventListener('webglcontextrestored', () => {
      initGL();
    });
    initGL();
    resize();
    requestAnimationFrame(frame);
    return {
      setHour: (h) => {
        override = h;
        last = 0;
      },
      setCalm: (c) => {
        if (calm !== !!c) {
          calm = !!c;
          resize();
        }
      },
      onDay: (fn) => {
        onDay = fn;
      },
      setMedia: (el) => {
        mediaEl = el;
        mediaDirty = true;
        mediaFail = false;
        if (video !== !!el) {
          video = !!el;
          videoSince = performance.now();
        }
        glc.style.zIndex = el && gl && progM ? '1' : '0';
      },
      setGrade: (n, w) => {
        gNT = n;
        gWT = w;
      },
      setOmens: (o) => {
        Object.assign(omen, o);
      },
      setScene: (v) => {
        scene = v === 'meadow' ? 'meadow' : 'forest';
        rings.length = 0;
        last = 0;
      },
      gust: () => {
        if (reduce.matches) return;
        gust = 1;
        const d = new Date(),
          t = override == null ? d.getHours() + d.getMinutes() / 60 : override,
          sparks = state(t).day < 0.4;
        for (let i = 0; i < 46; i++)
          bursts.push({
            x: -0.04 - R() * 0.45,
            y: 0.05 + R() * 0.85,
            vx: 0.3 + R() * 0.4,
            vy: (R() - 0.45) * 0.1,
            z: 0.6 + R() * 1.2,
            r: R() * 6.28,
            vr: (R() - 0.5) * 7,
            p: R() * 6.28,
            c: LC[(R() * LC.length) | 0],
            spark: sparks,
            life: 14,
          });
        if (scene !== 'meadow')
          for (let i = 0; i < 5; i++) rings.push({ x: R(), d: 0.1 + R() * 0.8, age: -i * 0.25 });
      },
    };
  })();

  /* ---------- footage: your own clips behind everything, chosen by the hour ---------- */
  const Footage = (function () {
    const vids = [$('#vidA'), $('#vidB')],
      still = $('#still'),
      grade = $('#grade');
    let cur = 0,
      curKey = '',
      srcs = {},
      lastT = 12;
    const FALL = {
      dawn: ['dawn', 'sunset', 'day', 'night'],
      day: ['day', 'dawn', 'sunset', 'night'],
      sunset: ['sunset', 'dawn', 'day', 'night'],
      night: ['night', 'sunset', 'day', 'dawn'],
    };
    const slotFor = (t) =>
      t < 5 ? 'night' : t < 8 ? 'dawn' : t < 16.5 ? 'day' : t < 19.33 ? 'sunset' : 'night';
    function clear() {
      curKey = '';
      vids.forEach((v) => {
        v.style.opacity = 0;
        v.pause();
      });
      still.style.opacity = 0;
      grade.style.background = 'transparent';
      Scene.setMedia(null);
      Scene.setGrade(0, 0);
    }
    function update(t) {
      if (t == null) t = lastT;
      lastT = t;
      const slot = slotFor(t),
        pick = FALL[slot].find((k) => srcs[k]);
      if (!pick) {
        if (curKey) clear();
        return;
      }
      const src = srcs[pick],
        key = pick + '|' + src.url,
        borrowed = pick !== slot;
      /* a clip borrowed from another time of day is tinted towards this one */
      Scene.setGrade(
        borrowed && slot === 'night' ? 1 : 0,
        borrowed && (slot === 'sunset' || slot === 'dawn') ? 1 : 0
      );
      if (!borrowed) {
        grade.style.background = 'transparent';
      } else if (slot === 'night') {
        grade.style.mixBlendMode = 'multiply';
        grade.style.background = 'rgb(34,44,92)';
      } else if (slot === 'day') {
        grade.style.mixBlendMode = 'soft-light';
        grade.style.background = 'rgba(190,225,255,.3)';
      } else {
        grade.style.mixBlendMode = 'soft-light';
        grade.style.background = 'linear-gradient(rgba(255,140,90,.55),rgba(255,190,120,.4))';
      }
      if (key === curKey) return;
      curKey = key;
      if (src.kind === 'image') {
        const im = new Image();
        im.onload = () => {
          if (curKey !== key) return;
          still.src = src.url;
          still.style.opacity = 1;
          vids.forEach((v) => {
            v.style.opacity = 0;
            v.pause();
          });
          Scene.setMedia(im);
        };
        im.onerror = () => {
          if (curKey === key) clear();
        };
        im.src = src.url;
        return;
      }
      const next = vids[1 - cur],
        old = vids[cur];
      cur = 1 - cur;
      next.src = src.url;
      const show = () => {
        if (curKey !== key) return;
        const p = next.play();
        if (p && p.catch) p.catch(() => {});
        next.style.opacity = 1;
        old.style.opacity = 0;
        still.style.opacity = 0;
        Scene.setMedia(next);
        setTimeout(() => {
          if (vids[cur] === next) old.pause();
        }, 1900);
      };
      next.addEventListener('loadeddata', show, { once: true });
      next.addEventListener(
        'error',
        () => {
          if (curKey === key) clear();
        },
        { once: true }
      );
      next.load();
    }
    addEventListener(
      'pointerdown',
      () => {
        if (curKey && vids[cur].getAttribute('src')) {
          const p = vids[cur].play();
          if (p && p.catch) p.catch(() => {});
        }
      },
      { passive: true }
    );
    return {
      set: (m) => {
        srcs = m || {};
        update();
      },
      update: update,
    };
  })();

  VW.Scene = Scene;
  VW.Footage = Footage;
})();
