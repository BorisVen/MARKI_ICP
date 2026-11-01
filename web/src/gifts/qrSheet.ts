import QRCode from 'qrcode';

export type QrItem = { url: string; label: string };

const PER_SHEET = 12;
const WIDTH = 1080;
const GAP = 30;

/**
 * White, print-friendly PNG sheets with the chosen QR codes (up to 12 on each),
 * ready to send to a group: everyone scans a code of their own.
 */
export async function renderQrSheets(items: QrItem[], title: string, caption: string): Promise<Blob[]> {
  const sheets: Blob[] = [];
  for (let i = 0; i < items.length; i += PER_SHEET) {
    const part = items.slice(i, i + PER_SHEET);
    const cols = Math.min(3, part.length);
    const rows = Math.ceil(part.length / cols);
    const cell = Math.floor((WIDTH - GAP * (cols + 1)) / cols);
    const head = 130;
    const foot = 80;
    const rowH = cell + 56;
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = head + rows * (rowH + GAP) + foot;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0b0f14';
    ctx.textAlign = 'center';
    ctx.font = '700 44px system-ui, sans-serif';
    ctx.fillText(title.length > 40 ? `${title.slice(0, 39)}…` : title, WIDTH / 2, 70, WIDTH - 2 * GAP);
    ctx.fillStyle = '#5b6673';
    ctx.font = '26px system-ui, sans-serif';
    ctx.fillText(items.length > PER_SHEET ? `Marki · аркуш ${i / PER_SHEET + 1} з ${Math.ceil(items.length / PER_SHEET)}` : 'Marki', WIDTH / 2, 110);
    for (const [n, item] of part.entries()) {
      const qr = document.createElement('canvas');
      await QRCode.toCanvas(qr, item.url, { width: cell, margin: 2, errorCorrectionLevel: 'M' });
      const x = GAP + (n % cols) * (cell + GAP);
      const y = head + Math.floor(n / cols) * (rowH + GAP);
      ctx.drawImage(qr, x, y, cell, cell);
      ctx.fillStyle = '#0b0f14';
      ctx.font = '600 30px system-ui, sans-serif';
      ctx.fillText(item.label, x + cell / 2, y + cell + 40, cell);
    }
    ctx.fillStyle = '#5b6673';
    ctx.font = '28px system-ui, sans-serif';
    ctx.fillText(caption, WIDTH / 2, canvas.height - 34, WIDTH - 2 * GAP);
    sheets.push(await new Promise<Blob>((ok, no) => canvas.toBlob(b => (b ? ok(b) : no(new Error('Не вдалося створити зображення'))), 'image/png')));
  }
  return sheets;
}
