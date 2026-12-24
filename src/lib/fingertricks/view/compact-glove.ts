import * as THREE from "three";
import { MeshoptDecoder } from "meshoptimizer/decoder";

// LFG2. Independent of the legacy glove file at runtime. Geometry is shared
// between the left and right hands, including the four bone weights.
export async function decodeCompactGlove(data: ArrayBuffer) {
  const error = () => Error("自研模型手套数据异常");
  if (data.byteLength <= 16) throw error();
  const header = new DataView(data);
  const count = header.getUint32(4, true);
  const indices = header.getUint32(8, true);
  const vertexBytes = header.getUint32(12, true);
  if (header.getUint32(0) !== 0x4c464732 || count < 4 || count > 65535 ||
      indices !== 6 * count - 12 || !vertexBytes || 16 + vertexBytes >= data.byteLength) throw error();

  await MeshoptDecoder.ready;
  const records = new Uint8Array(count * 16);
  const triangles = new Uint16Array(indices);
  MeshoptDecoder.decodeVertexBuffer(records, count, 16, new Uint8Array(data, 16, vertexBytes));
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(triangles.buffer), indices, 2, new Uint8Array(data, 16 + vertexBytes));
  if (triangles.some(i => i >= count)) throw error();

  const coords = new DataView(records.buffer);
  const points = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const skin = new THREE.InterleavedBuffer(new Uint8Array(count * 8), 8);
  const normal = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const start = i * 16;
    for (let k = 0; k < 3; k++) points[3*i+k] = coords.getInt16(start + 2*k, true) * .00001;
    // Unfold the two-byte octahedral encoding of the original smooth normal.
    const x = records[start + 6] / 127 - 1, y = records[start + 7] / 127 - 1;
    const z = 1 - Math.abs(x) - Math.abs(y);
    normal.set(x, y, z);
    if (z < 0) {
      normal.x = (x < 0 ? -1 : 1) * (1 - Math.abs(y));
      normal.y = (y < 0 ? -1 : 1) * (1 - Math.abs(x));
    }
    normal.normalize().toArray(normals, i * 3);
    skin.array.set(records.subarray(start + 8, start + 16), i * 8);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(points, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute("jointIds", new THREE.InterleavedBufferAttribute(skin, 4, 0));
  geometry.setAttribute("influence", new THREE.InterleavedBufferAttribute(skin, 4, 4, true));
  geometry.setIndex(new THREE.BufferAttribute(triangles, 1));
  return geometry;
}
