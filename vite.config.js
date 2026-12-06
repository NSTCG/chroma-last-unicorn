import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import JSZip from 'jszip';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// `skipZip` only copies 2026/ and skips the deployable dist.zip archive —
// used by the fast iteration build (`vite build --mode fast`).
const copy2026AndDistZipPlugin = ({ skipZip = false } = {}) => ({
  name: 'copy-2026-and-dist-zip',
  async closeBundle() {
    const srcDir = path.resolve(__dirname, '2026');
    const destDir = path.resolve(__dirname, 'dist/2026');
    if (fs.existsSync(srcDir)) {
      fs.cpSync(srcDir, destDir, { recursive: true, force: true });
      console.log('✓ Copied 2026/ to dist/2026/ for Netlify/production deployment');
    }

    if (skipZip) {
      console.log('⚡ Fast build: skipped dist.zip — run `npm run build` for the deployable archive');
      return;
    }

    const distDir = path.resolve(__dirname, 'dist');
    const rootZipPath = path.resolve(__dirname, 'dist.zip');
    if (fs.existsSync(distDir)) {
      const zip = new JSZip();
      function addDirToZip(currentDir, relativePath = '') {
        const entries = fs.readdirSync(currentDir, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = path.join(currentDir, entry.name);
          const entryRelPath = relativePath ? `${relativePath}/${entry.name}` : entry.name;
          if (entry.isDirectory()) {
            addDirToZip(fullPath, entryRelPath);
          } else if (entry.isFile()) {
            zip.file(entryRelPath, fs.readFileSync(fullPath));
          }
        }
      }
      addDirToZip(distDir);
      const buffer = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 9 }
      });
      fs.writeFileSync(rootZipPath, buffer);
      console.log(`✓ Created root dist.zip (${buffer.length.toLocaleString()} bytes) at ${rootZipPath}`);
    }
  }
});

export default defineConfig(({ mode }) => {
  const isDev = mode === 'development';
  // `vite build --mode fast` (npm run build:fast): esbuild-minified bundle,
  // no dist.zip archive — the quickest path to a testable dist/.
  const isFast = mode === 'fast';

  return {
    resolve: {
      alias: {
        '@devStudio': isDev
          ? path.resolve(__dirname, 'src/dev/devStudio.js')
          : path.resolve(__dirname, 'src/dev/devStudioEmpty.js')
      }
    },
    plugins: [
      viteSingleFile({
        removeOptionalTags: true,
        deleteInlinedFiles: true
      }),
      copy2026AndDistZipPlugin({ skipZip: isFast })
    ],
    define: {
      __DEV__: JSON.stringify(isDev)
    },
    build: {
      modulePreload: false,
      emptyOutDir: true,
      target: 'esnext',
      // esbuild minify: ~3x faster than Terser here, near-identical output size.
      minify: 'esbuild',
      reportCompressedSize: !isFast,
      rollupOptions: {
        external: ['/2026/webxr/three.js', './2026/webxr/three.js'],
        output: {
          manualChunks: undefined,
          inlineDynamicImports: true
        }
      }
    },
    server: {
      port: 5173,
      open: false,
      host: true
    }
  };
});
