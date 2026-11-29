import typescript from '@rollup/plugin-typescript';
import ts from 'typescript';

export default {
  input: 'src/index.ts',
  external: ['rxjs', 'aes-js'],
  plugins: [typescript({ typescript: ts })],
  output: [
    { file: 'dist/esm/index.mjs', format: 'es', sourcemap: true },
    { file: 'dist/cjs/index.cjs', format: 'cjs', sourcemap: true },
  ],
};
