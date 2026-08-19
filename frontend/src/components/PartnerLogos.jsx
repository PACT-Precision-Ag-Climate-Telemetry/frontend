import { useState, useEffect } from 'react'

// The organisations behind the project, in the order they were given: the two KMITL labs, the
// department it serves, the fund that paid for it, and the standard it reports against.
//
// Every one of these files is artwork with its own whitespace, and pinning them all to the same
// box height would size them by their padding rather than by their marks — the KMITL lab file is
// the extreme case: its logo occupies 20.7% of a square image, so at a 36px box the mark itself
// would render 8px tall.
//
// So each entry carries the bounding box of its actual ink, as a fraction of the file, and the
// logo is cropped to it. Those numbers are measured, not estimated: each image was drawn to a
// canvas and scanned for the extent of its non-white pixels. Re-measure if a file is replaced.
const PARTNERS = [
  {
    src: '/iot_kmitl.jpg',
    alt: 'IoT System & Information Engineering, KMITL',
    aspect: 2000 / 2000,
    box: [0.088, 0.400, 0.912, 0.607],
  },
  {
    src: '/landscape.svg',
    alt: 'KMITL AI Security Lab',
    aspect: 730 / 266,
    box: [0.007, 0.028, 0.983, 0.972],
  },
  {
    src: '/LOGO-DOAE-TH-EN-02-1021x1024.jpg',
    alt: 'กรมส่งเสริมการเกษตร',
    aspect: 1021 / 1024,
    box: [0.149, 0.149, 0.831, 0.850],
  },
  {
    // The file's own orange keyline is its outer edge, so there is nothing to crop away here.
    src: '/pmuc-logo.png',
    alt: 'บพข. — หน่วยบริหารและจัดการทุนด้านการเพิ่มความสามารถในการแข่งขันของประเทศ',
    aspect: 1200 / 606,
    box: [0, 0, 1, 1],
  },
  {
    src: '/logo-t-ver-91ef1bf2.webp',
    alt: 'T-VER',
    aspect: 150 / 150,
    box: [0.073, 0.053, 0.927, 0.940],
  },
]

function PartnerLogo({ src, alt, aspect, box: [fx0, fy0, fx1, fy1], height }) {
  // Scale the whole file up until the ink box alone is `height` tall, then window onto it.
  const imgH = height / (fy1 - fy0)
  const imgW = imgH * aspect
  return (
    <div
      className="shrink-0 overflow-hidden"
      style={{ height, width: (fx1 - fx0) * imgW }}
      title={alt}
    >
      <img
        src={src}
        alt={alt}
        className="max-w-none block"
        style={{ width: imgW, height: imgH, marginLeft: -fx0 * imgW, marginTop: -fy0 * imgH }}
      />
    </div>
  )
}

// Returns the logos as siblings rather than wrapping them in a row of its own. The strip spreads
// everything it holds edge to edge with justify-between, and a wrapper here would collapse all
// five into a single flex child — one clump pinned to one side, which is the opposite of the
// intent. The caller must therefore be a flex container; it is the only one, and it says so.
// The crop maths needs the target height as a number, so the breakpoint is read rather than
// expressed in CSS. Rendering both sizes and hiding one would mean ten <img> tags for five logos.
const DESKTOP = '(min-width: 768px)'

function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState(() => window.matchMedia(DESKTOP).matches)
  useEffect(() => {
    const mq = window.matchMedia(DESKTOP)
    const onChange = (e) => setIsDesktop(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return isDesktop
}

// 22px on a phone is what makes six logos fit without scrolling: measured, they come to 264px of
// ink, and with the strip's 16px padding either side that needs 296px — under the 320px of the
// narrowest phone still in use. Raising it much past 24 breaks that.
export default function PartnerLogos({ height }) {
  const isDesktop = useIsDesktop()
  height = height ?? (isDesktop ? 40 : 22)
  return (
    <>
      {PARTNERS.map((p) => (
        <PartnerLogo key={p.src} {...p} height={height} />
      ))}
    </>
  )
}
