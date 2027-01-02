import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
const lib = () => import('pdfjs-dist').then((p) => { p.GlobalWorkerOptions.workerSrc = workerUrl; return p })

export async function openPdf(blob: Blob) { return (await lib()).getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise }

/** Text layer of a PDF, line by line. Empty for scans. Runs entirely on the device. */
export async function pdfText(blob: Blob, maxPages = 4) {
  const pdf = await openPdf(blob), out: string[] = []
  for (let i = 1; i <= Math.min(pdf.numPages, maxPages); i++) {
    const c = await (await pdf.getPage(i)).getTextContent()
    let y: number | null = null, line = ''
    for (const it of c.items) {
      if (!('str' in it)) continue
      if (y !== null && Math.abs(it.transform[5] - y) > 3) { out.push(line); line = '' }
      line += (line && !line.endsWith(' ') ? ' ' : '') + it.str
      y = it.transform[5]
    }
    out.push(line)
  }
  void pdf.loadingTask.destroy()
  return out.map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n')
}

export async function renderPage(pdf: Awaited<ReturnType<typeof openPdf>>, n: number, width: number) {
  const page = await pdf.getPage(n), v = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width })
  const canvas = document.createElement('canvas')
  canvas.width = v.width; canvas.height = v.height
  await page.render({ canvas, viewport: v }).promise
  return canvas
}

/** Cuts the QR code out of a rendered page so it can be shown large. Returns the original pixels, never a re-encoding. */
export async function findQr(canvas: HTMLCanvasElement): Promise<string | null> {
  const { default: jsQR } = await import('jsqr')
  // jsQR misses codes that are very large or very small in the image, so look at several sizes and crop from the original.
  const long = Math.max(canvas.width, canvas.height)
  let r: ReturnType<typeof jsQR> = null, f = 1
  for (const side of [1000, long, 600]) {
    f = Math.min(1, side / long)
    const c = document.createElement('canvas')
    c.width = Math.round(canvas.width * f); c.height = Math.round(canvas.height * f)
    const ctx = c.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(canvas, 0, 0, c.width, c.height)
    r = jsQR(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height)
    if (r) break
  }
  if (!r) return null
  const L = r.location, xs = [L.topLeftCorner.x, L.topRightCorner.x, L.bottomLeftCorner.x, L.bottomRightCorner.x], ys = [L.topLeftCorner.y, L.topRightCorner.y, L.bottomLeftCorner.y, L.bottomRightCorner.y]
  const x = Math.min(...xs) / f, y = Math.min(...ys) / f, s = Math.max(Math.max(...xs) / f - x, Math.max(...ys) / f - y), pad = s * 0.1
  const out = document.createElement('canvas'), k = Math.max(1, Math.round(640 / (s + pad * 2)))
  out.width = out.height = (s + pad * 2) * k
  const o = out.getContext('2d')!
  o.imageSmoothingEnabled = false
  o.fillStyle = '#fff'; o.fillRect(0, 0, out.width, out.height)
  o.drawImage(canvas, x - pad, y - pad, s + pad * 2, s + pad * 2, 0, 0, out.width, out.height)
  return out.toDataURL('image/png')
}

export async function imageCanvas(blob: Blob, max = 2400) {
  const bmp = await createImageBitmap(blob), k = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = bmp.width * k; c.height = bmp.height * k
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  return c
}
