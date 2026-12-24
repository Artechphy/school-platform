import { useState } from 'react';
import { Check, Copy, QrCode } from 'lucide-react';
import { Button } from './Button';

interface QrCardProps {
  code: string;
  label?: string;
  interactionId?: string;
  dimmed?: boolean;
}

const MATRIX_SIZE = 21;

function isFinderCell(r: number, c: number): boolean | null {
  const corners: Array<[number, number]> = [
    [0, 0],
    [0, MATRIX_SIZE - 7],
    [MATRIX_SIZE - 7, 0],
  ];
  for (const [top, left] of corners) {
    if (r >= top && r < top + 7 && c >= left && c < left + 7) {
      const dr = r - top;
      const dc = c - left;
      if (dr === 0 || dr === 6 || dc === 0 || dc === 6) return true;
      if (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4) return true;
      return false;
    }
  }
  if (
    (r === 7 && (c <= 7 || c >= MATRIX_SIZE - 8)) ||
    (c === 7 && (r <= 7 || r >= MATRIX_SIZE - 8)) ||
    (r === MATRIX_SIZE - 8 && c <= 7) ||
    (c === MATRIX_SIZE - 8 && r <= 7)
  ) {
    return false;
  }
  return null;
}

function buildQrMatrix(code: string): boolean[][] {
  let seed = 2166136261;
  for (let i = 0; i < code.length; i += 1) {
    seed ^= code.charCodeAt(i);
    seed = Math.imul(seed, 16777619) >>> 0;
  }

  const rows: boolean[][] = [];
  for (let r = 0; r < MATRIX_SIZE; r += 1) {
    const row: boolean[] = [];
    for (let c = 0; c < MATRIX_SIZE; c += 1) {
      const finder = isFinderCell(r, c);
      if (finder !== null) {
        row.push(finder);
        continue;
      }
      if (r === 6 || c === 6) {
        row.push((r + c) % 2 === 0);
        continue;
      }
      const mix = (seed ^ Math.imul(r + 11, 73856093) ^ Math.imul(c + 19, 19349663)) >>> 0;
      row.push((mix & 1) === 1 || (mix % 5 === 0));
    }
    rows.push(row);
  }
  return rows;
}

export function QrCard({ code, label = '电子票核销二维码', interactionId, dimmed = false }: QrCardProps) {
  const [copied, setCopied] = useState(false);
  const matrix = buildQrMatrix(code);

  const handleCopy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      }
    } catch {
      // Clipboard API may be unavailable in restricted headless contexts
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className={`xj-qr-card ${dimmed ? 'xj-qr-card--dimmed' : ''}`}
      data-widget-type="qrcode"
      data-interaction-id={interactionId}
    >
      <div className="xj-caption" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
        <QrCode size={15} strokeWidth={1.75} />
        <span>{label}</span>
      </div>

      <div className="xj-qr-box" aria-label={`核销二维码 ${code}`}>
        <svg
          viewBox={`0 0 ${MATRIX_SIZE + 2} ${MATRIX_SIZE + 2}`}
          role="img"
          aria-label={`电子票码 ${code}`}
          style={{ inlineSize: '100%', blockSize: '100%' }}
        >
          <rect width={MATRIX_SIZE + 2} height={MATRIX_SIZE + 2} fill="#FFFFFF" rx="1" />
          {matrix.map((row, r) =>
            row.map((filled, c) =>
              filled ? (
                <rect
                  key={`${r}-${c}`}
                  x={c + 1}
                  y={r + 1}
                  width="1"
                  height="1"
                  fill={dimmed ? '#94A3B8' : '#0F172A'}
                />
              ) : null,
            ),
          )}
        </svg>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
        <span className="xj-mono xj-qr-code-text">{code}</span>
        <Button variant="secondary" size="sm" onClick={handleCopy}>
          {copied ? <Check size={14} strokeWidth={1.75} /> : <Copy size={14} strokeWidth={1.75} />}
          <span>{copied ? '已复制票码' : '复制票码'}</span>
        </Button>
      </div>
    </div>
  );
}
