import * as THREE from "three";
import { CUBE_STYLE_SPECS, cubeCornerRadius, type CubeStyle } from "@/lib/cube/cube-style";

const FLAT_CORNER_SEGMENTS = 3;

// Round only the (+X, +Y, +Z) tip. The three sticker faces share a spherical
// cap, while the faces touching neighboring pieces remain full squares.
function classicCornerBody(size: number, radius: number) {
  const h = size / 2;
  const center = h - radius;
  // The sphere intersects each outer face in a circle of radius r.
  const tip = center + radius * Math.sqrt(2 / 3);
  const positions = [tip, tip, tip];
  const indices: number[] = [];

  for (let axis = 0; axis < 3; axis++) {
    // Cycle XYZ to build the same profile on each face with consistent winding.
    function vertex(x: number, y: number, z: number) {
      const offset = positions.length;
      positions[offset + axis] = x;
      positions[offset + (axis + 1) % 3] = y;
      positions[offset + (axis + 2) % 3] = z;
      return offset / 3;
    }
    const origin = vertex(-h, -h, -h), right = vertex(h, -h, -h);
    const base = vertex(-h, -h, h), start = vertex(h, -h, h), end = vertex(-h, h, h);
    indices.push(origin, right, start, origin, start, base);

    let prev = vertex(h, center, h);
    indices.push(base, start, prev);
    for (let i = 1; i <= FLAT_CORNER_SEGMENTS; i++) {
      const angle = i * Math.PI / (2 * FLAT_CORNER_SEGMENTS);
      const next = vertex(center + radius * Math.cos(angle), center + radius * Math.sin(angle), h);
      indices.push(base, prev, next, 0, next, prev);
      prev = next;
    }
    indices.push(base, prev, end);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  return geometry;
}

// The classic stickers and all back-face projections use one flat contour.
function roundedSticker(size: number, radius: number) {
  const center = size / 2 - radius;
  const positions = [0, 0, 0];
  const normals = [0, 0, 1];
  const indices: number[] = [];
  const count = 4 * (FLAT_CORNER_SEGMENTS + 1);
  for (let i = 0; i < count; i++) {
    const corner = Math.floor(i / (FLAT_CORNER_SEGMENTS + 1));
    const angle = (corner + (i % (FLAT_CORNER_SEGMENTS + 1)) / FLAT_CORNER_SEGMENTS) * Math.PI / 2;
    positions.push(
      (corner === 0 || corner === 3 ? center : -center) + Math.cos(angle) * radius,
      (corner < 2 ? center : -center) + Math.sin(angle) * radius,
      0,
    );
    normals.push(0, 0, 1);
    indices.push(0, i + 1, (i + 1) % count + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  return geometry;
}

// Each side of a molded piece wraps to 45° at an outside edge, meeting the
// adjacent color exactly. At an internal seam it rolls down into the shadow.
function moldedFace(half: number, radius: number, outerX: boolean, outerY: boolean) {
  const seam = [0, 0.64, 1.08, Math.PI / 2];
  const edge = [0, Math.PI / 8, Math.PI / 4];
  const steps = (outer: boolean) => [...seam.slice().reverse().map(a => -a), ...(outer ? edge : seam)];
  const xs = steps(outerX), ys = steps(outerY);
  const geometry = new THREE.PlaneGeometry(1, 1, xs.length - 1, ys.length - 1);
  const { position, normal, uv } = geometry.attributes;
  const core = half - radius;
  const n = new THREE.Vector3();
  const shade = (angle: number) => Math.abs(angle) === Math.PI / 2 ? 0.06 : Math.abs(angle) > Math.PI / 4 ? 0.51 : 1;
  for (let j = 0; j < ys.length; j++) {
    for (let i = 0; i < xs.length; i++) {
      const k = j * xs.length + i;
      const x = xs[i], y = -ys[j];
      const outside = (outerX && x > 0) || (outerY && y < 0);
      if (outside) {
        n.set(Math.tan(x), Math.tan(y), 1).normalize();
      } else {
        // Map the internal junction to a hemisphere, including its quarter-circle rim.
        const u = Math.sin(x), v = Math.sin(y);
        n.set(u * Math.sqrt(1 - v * v / 2), v * Math.sqrt(1 - u * u / 2), Math.cos(x) * Math.cos(y));
      }
      position.setXYZ(k,
        (i < seam.length ? -core : core) + radius * n.x,
        (j < seam.length ? core : -core) + radius * n.y,
        radius * (n.z - 1),
      );
      normal.setXYZ(k, n.x, n.y, n.z);
      uv.setXY(k, shade(x) * shade(y), outside ? 1 : 0.26);
    }
  }
  return geometry;
}

const moldedLighting: THREE.MeshBasicMaterial["onBeforeCompile"] = (shader) => {
  shader.vertexShader = `
    centroid varying vec2 facePoint;
    centroid varying vec2 lighting;
    void main() {
      vec4 p = modelViewMatrix * vec4(position, 1.0);
      vec3 n = normalize(normalMatrix * normal);
      float light = 1.035 + 0.16 * n.y + 0.09 * n.x + 0.08 * p.y - 0.026 * p.x;
      float softbox = max(0.0, dot(n, vec3(-0.46, 0.61, 0.64)));
      float sheen = (1.0 - normal.z) * (0.068 + 0.45 * softbox * softbox) * uv.y;
      lighting = vec2(light, sheen) * uv.x;
      facePoint = position.xy;
      gl_Position = projectionMatrix * p;
    }
  `;
  shader.fragmentShader = `
    uniform vec3 diffuse;
    uniform float opacity;
    centroid varying vec2 facePoint;
    centroid varying vec2 lighting;
    void main() {
      float luma = dot(diffuse, vec3(0.213, 0.715, 0.072));
      vec3 pigment = max(vec3(0.0), mix(vec3(luma), diffuse, 1.055));
      #ifdef IVORY
        // A flush inlay with a fine contact line, without a second mesh.
        vec2 d = abs(facePoint) - (INLAY_HALF - INLAY_RADIUS);
        float sd = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - INLAY_RADIUS;
        float aa = clamp(0.55 * fwidth(sd), 0.001, 0.02);
        pigment = mix(pigment, FRAME_COLOR * 0.86, smoothstep(-aa, aa, sd));
        pigment *= 0.61 + 0.39 * smoothstep(0.0, 0.008 + aa, abs(sd));
      #endif
      // Compress bright neutrals so white pieces retain their surface texture.
      vec3 lit = pigment * lighting.x;
      float neutral = min(lit.r, min(lit.g, lit.b));
      lit -= 0.85 * max(0.0, neutral - 0.81);
      gl_FragColor = vec4(lit + lighting.y, opacity);
      #include <colorspace_fragment>
      float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))));
      gl_FragColor.rgb += (grain - 0.5) * 0.014;
    }
  `;
};

export function createCubeStyleAssets(style: CubeStyle) {
  const spec = CUBE_STYLE_SPECS[style];
  const { bodySize, stickerSize, radius, offset } = spec;
  const body = new THREE.BoxGeometry(bodySize, bodySize, bodySize);
  const corner = style === "classic" ? classicCornerBody(bodySize, cubeCornerRadius(style)) : null;
  const roll = style === "matte" ? radius : style === "ivory" ? 0.043 : 0;
  const molded = roll ? [
    moldedFace(offset, roll, false, false),
    moldedFace(offset, roll, true, false),
    moldedFace(offset, roll, true, true),
  ] : null;
  const flatSticker = roundedSticker(stickerSize, radius);
  const projectionBorder: THREE.EdgesGeometry = new THREE.EdgesGeometry(flatSticker);
  const ivoryDefines = style === "ivory" ? {
    IVORY: 1, INLAY_HALF: stickerSize / 2, INLAY_RADIUS: radius,
    FRAME_COLOR: `vec3(${new THREE.Color(spec.bodyColor).toArray().join(",")})`,
  } : null;
  return {
    spec, flatSticker, projectionBorder,
    bodyMesh(x: number, y: number, z: number, material: THREE.MeshBasicMaterial) {
      const tip = x !== 0 && y !== 0 && z !== 0 ? corner : null;
      const mesh = new THREE.Mesh(tip ?? body, material);
      if (tip) mesh.scale.set(x, y, z);
      if (molded) {
        // Recess only the exposed sides. Internal faces still meet without gaps.
        const inset = 0.5 - offset + roll;
        mesh.position.set(x, y, z).multiplyScalar(-inset / 2);
        mesh.scale.set(1 - Math.abs(x) * inset, 1 - Math.abs(y) * inset, 1 - Math.abs(z) * inset);
        if (!material.transparent) material.color.multiplyScalar(0.28);
      }
      return mesh;
    },
    applyFaceStyle(mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>, x: number, y: number, z: number) {
      if (!molded) return;
      const p = new THREE.Vector3(x, y, z).applyQuaternion(mesh.quaternion.clone().invert()).round();
      const sides = Math.abs(p.x) + Math.abs(p.y);
      mesh.geometry = molded[sides];
      // PlaneGeometry runs its rows from +Y to -Y, so the corner patch wraps +X and -Y.
      if (sides) mesh.rotateZ(Math.atan2(p.y, p.x) + (sides === 2 ? Math.PI / 4 : 0));
      if (ivoryDefines) mesh.material.defines = ivoryDefines;
      mesh.material.onBeforeCompile = moldedLighting;
    },
    dispose() {
      body.dispose();
      corner?.dispose();
      molded?.forEach(face => face.dispose());
      flatSticker.dispose();
      projectionBorder.dispose();
    },
  };
}
