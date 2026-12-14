import * as THREE from "three";
import { CUBE_STYLE_SPECS, type CubeStyle } from "@/lib/cube/cube-style";

// One indexed box shared by all 27 pieces. Only the edge strips need subdivisions.
function satinBody(size: number) {
  const geometry = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3);
  const { position, normal } = geometry.attributes;
  const direction = new THREE.Vector3();
  const radius = 0.05;
  const core = size / 2 - radius;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    direction.set(Math.round(2 * x), Math.round(2 * y), Math.round(2 * z)).normalize();
    position.setXYZ(i,
      Math.sign(x) * core + direction.x * radius,
      Math.sign(y) * core + direction.y * radius,
      Math.sign(z) * core + direction.z * radius,
    );
    normal.setXYZ(i, direction.x, direction.y, direction.z);
  }
  return geometry;
}

// A flat rounded sticker uses a single contour. For satin the two extra
// contours form a shallow bevel in the same draw call.
function roundedSticker(size: number, radius: number, beveled = false) {
  const center = size / 2 - radius;
  const positions = [0, 0, 0];
  const normals = [0, 0, 1];
  const indices: number[] = [];
  const segments = beveled ? 2 : 3;
  const count = 4 * (segments + 1);
  function ring(r: number, z: number, tilt: number) {
    const first = positions.length / 3;
    for (let i = 0; i < count; i++) {
      const corner = Math.floor(i / (segments + 1));
      const angle = (corner + (i % (segments + 1)) / segments) * Math.PI / 2;
      const x = Math.cos(angle), y = Math.sin(angle);
      positions.push(
        (corner === 0 || corner === 3 ? center : -center) + x * r,
        (corner < 2 ? center : -center) + y * r,
        z,
      );
      normals.push(x * Math.sin(tilt), y * Math.sin(tilt), Math.cos(tilt));
      const a = first + i, b = first + (i + 1) % count;
      if (first === 1) indices.push(0, a, b);
      else indices.push(a - count, a, b, a - count, b, b - count);
    }
  }
  if (beveled) {
    ring(radius - 0.046, 0, 0.07);
    ring(radius - 0.014, -0.008, 0.5);
    ring(radius, -0.05, 1.25);
  } else {
    ring(radius, 0, 0);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  return geometry;
}

// Vertex lighting keeps the matte finish independent of screen resolution.
const satinLighting: THREE.MeshBasicMaterial["onBeforeCompile"] = (shader) => {
  shader.vertexShader = `
    uniform vec3 diffuse;
    varying vec3 litColor;
    void main() {
      vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
      vec3 n = normalize(normalMatrix * normal);
      float light = 0.97 + 0.14 * n.y - 0.04 * n.x + 0.04 * viewPosition.y;
      float edge = 1.0 - abs(n.z);
      #ifdef SHELL
        litColor = diffuse * light + vec3(0.012 * edge);
      #else
        float bevel = 1.0 - normal.z;
        float sheen = 0.022 * max(0.0, n.y + 0.3) * smoothstep(0.0, 0.12, bevel);
        litColor = diffuse * light * (1.0 - 0.55 * bevel) + vec3(sheen + 0.006 * edge);
      #endif
      gl_Position = projectionMatrix * viewPosition;
    }
  `;
  shader.fragmentShader = `
    uniform float opacity;
    varying vec3 litColor;
    void main() {
      gl_FragColor = vec4(litColor, opacity);
      #include <colorspace_fragment>
    }
  `;
};

export function createCubeStyleAssets(style: CubeStyle) {
  const satin = style === "satin";
  const spec = CUBE_STYLE_SPECS[style];
  const { bodySize, stickerSize, radius } = spec;
  const body = satin ? satinBody(bodySize) : new THREE.BoxGeometry(bodySize, bodySize, bodySize);
  const projection = roundedSticker(stickerSize, radius);
  const sticker = satin ? roundedSticker(stickerSize, radius, true) : projection;
  const projectionBorder: THREE.EdgesGeometry = new THREE.EdgesGeometry(projection);
  return {
    spec, body, sticker, projection, projectionBorder,
    material(parameters: THREE.MeshBasicMaterialParameters, shell = false) {
      const material = new THREE.MeshBasicMaterial(parameters);
      if (satin) {
        if (shell) material.defines = { SHELL: 1 };
        material.onBeforeCompile = satinLighting;
      }
      return material;
    },
    dispose() {
      body.dispose();
      if (sticker !== projection) sticker.dispose();
      projection.dispose();
      projectionBorder.dispose();
    },
  };
}
