import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';

async function runBuildPipeline() {
  console.log('\x1b[36m%s\x1b[0m', '═══════════════════════════════════════════════════════');
  console.log('\x1b[35m%s\x1b[0m', '  🌟 CHROMA: THE LAST UNICORN — DIRECTOR\'S CUT');
  console.log('\x1b[32m%s\x1b[0m', '     Clean Distribution & Netlify ZIP Pipeline');
  console.log('\x1b[36m%s\x1b[0m', '═══════════════════════════════════════════════════════');

  const distDir = path.resolve('dist');
  const htmlPath = path.join(distDir, 'index.html');

  if (!fs.existsSync(htmlPath)) {
    console.error('\x1b[31mError: dist/index.html not found! Run "vite build" first.\x1b[0m');
    process.exit(1);
  }

  // Ensure 2026/ folder is in dist/2026/
  const src2026 = path.resolve('2026');
  const dest2026 = path.join(distDir, '2026');
  if (fs.existsSync(src2026)) {
    fs.cpSync(src2026, dest2026, { recursive: true, force: true });
    console.log('\x1b[32m✓ Verified 2026/ in dist/2026/\x1b[0m');
  }

  // Ensure public/ audio is in dist/audio/
  const srcAudio = path.resolve('public/audio');
  const destAudio = path.join(distDir, 'audio');
  if (fs.existsSync(srcAudio)) {
    fs.cpSync(srcAudio, destAudio, { recursive: true, force: true });
    console.log('\x1b[32m✓ Verified audio/ in dist/audio/\x1b[0m');
  }

  const html = fs.readFileSync(htmlPath, 'utf-8');
  const rawHtmlSize = Buffer.byteLength(html, 'utf-8');
  console.log(`\x1b[33mDistribution HTML bundle size: ${rawHtmlSize.toLocaleString()} bytes\x1b[0m`);

  // 1. Create root dist.zip archive for direct Netlify drag-and-drop deployment
  console.log('\x1b[34mGenerating root dist.zip archive for Netlify...\x1b[0m');
  const distZip = new JSZip();

  function addDirToZip(currentDir, relativePath = '') {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      const entryRelPath = relativePath ? `${relativePath}/${entry.name}` : entry.name;

      if (entry.isDirectory()) {
        addDirToZip(fullPath, entryRelPath);
      } else if (entry.isFile()) {
        const fileData = fs.readFileSync(fullPath);
        distZip.file(entryRelPath, fileData);
      }
    }
  }

  addDirToZip(distDir);

  const distZipBuffer = await distZip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 }
  });

  const rootZipPath = path.resolve('dist.zip');
  fs.writeFileSync(rootZipPath, distZipBuffer);
  console.log(`\x1b[32m✓ Created root dist.zip (${distZipBuffer.length.toLocaleString()} bytes) at ${rootZipPath}\x1b[0m`);

  // 2. Also create dist/game.zip
  const gameZipPath = path.join(distDir, 'game.zip');
  fs.writeFileSync(gameZipPath, distZipBuffer);
  console.log(`\x1b[32m✓ Created dist/game.zip (${distZipBuffer.length.toLocaleString()} bytes)\x1b[0m`);

  console.log('\n\x1b[36m%s\x1b[0m', '───────────────────────────────────────────────────────');
  console.log('\x1b[1m\x1b[32m  ✨ NETLIFY & WEBXR BUNDLE READY TO DEPLOY!\x1b[0m');
  console.log(`  File:        ${rootZipPath}`);
  console.log(`  Zip Size:    \x1b[1m\x1b[33m${distZipBuffer.length.toLocaleString()} bytes\x1b[0m`);
  console.log(`  Included:    dist/index.html, dist/2026/, dist/audio/`);
  console.log('\x1b[36m%s\x1b[0m\n', '───────────────────────────────────────────────────────');
}

runBuildPipeline().catch(console.error);

