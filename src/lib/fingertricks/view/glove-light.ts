// Both skins use the same material. Shadow probes are in object space
// (metres, squared radii), lighting directions are in view space.
export const gloveOcclusion = `
  uniform vec4 segments[15];
  float gloveShadow(vec3 transformed, vec3 objectNormal, float cubeShade) {
    float nearby=0.;
    for(int i=0;i<15;i++){
      vec3 d=segments[i].xyz-transformed;
      float dist2=dot(d,d)+.000001;
      float facing=max(0.,dot(d,objectNormal)*inversesqrt(dist2));
      nearby+=facing*min(1.,segments[i].w/dist2)*(1.-smoothstep(.0005,.0036,dist2));
    }
    return (1.-.48*cubeShade)*(1.-.58*nearby/(.48+nearby));
  }
`;

export const gloveLighting = `
  vec3 lightGlove(vec3 surfaceNormal, vec3 toEye, vec3 glaze, float activeFinger, float occlusion) {
    vec3 N=normalize(surfaceNormal), V=normalize(toEye);
    vec3 K=normalize(vec3(-.45,1.,.64)), F=normalize(vec3(.94,.16,.25));
    float key=.5+.5*dot(N,K);
    float fill=max(0.,dot(N,F));
    float rim=pow(1.-max(0.,dot(N,V)),3.);
    float gloss=pow(max(0.,dot(N,normalize(K+V))),19.);
    glaze=mix(glaze,vec3(.028,.255,.97),activeFinger*.92);
    vec3 light=mix(vec3(.19,.235,.34),vec3(.955,.965,.99),key*key);
    light+=fill*vec3(.12,.145,.18);
    // A cool edge separates the glove from the light stage at grazing angles.
    vec3 outgoingLight=(light*glaze+gloss*.078)*occlusion;
    outgoingLight=mix(outgoingLight,vec3(.17,.29,.51)*occlusion,.38*rim);
    return outgoingLight;
  }
`;
