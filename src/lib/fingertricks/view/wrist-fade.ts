// All distances are in millimetres. Project the arm onto the view plane so
// the fade follows the wrist. Keep the closed end visible when seen head-on.
export const wristFade = `
  float wristOpacity(vec3 offset, vec3 axis, vec3 eye, float mask) {
    vec3 dir = normalize(eye);
    vec3 projected = axis - dir*dot(dir,axis);
    float extent = length(projected);
    float along = dot(offset,projected)/max(.001,extent);
    return mix(1.,smoothstep(-27.,34.,along),mask*smoothstep(.05,.59,extent));
  }
`;
