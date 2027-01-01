import assert from 'node:assert/strict';
import sharp from 'sharp';

async function main(): Promise<void> {
  switch (process.argv[2]) {
    case 'sample':
      await sharp({
        create: {
          width: 640,
          height: 480,
          channels: 3,
          background: '#336699',
        },
      }).png().toFile('sample.png');
      console.log('sample.png 640x480');
      break;
    case 'check': {
      const { format, width, height } = await sharp('thumbnail.jpg').metadata();
      assert.equal(format, 'jpeg');
      assert.equal(width, 320);
      assert.equal(height, 240);
      console.log(`${format} ${width}x${height}`);
      break;
    }
    default:
      throw new Error('Expected sample or check');
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
