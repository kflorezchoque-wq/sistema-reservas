import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeCanvas } from 'qrcode.react';
import { Check, Copy, Download, ExternalLink, Printer } from 'lucide-react';
import type { Business } from '../../types/database';

interface ShareQrTabProps {
  business: Business;
}

export default function ShareQrTab({ business }: ShareQrTabProps) {
  const [copied, setCopied] = useState(false);
  const qrWrapperRef = useRef<HTMLDivElement>(null);

  const publicUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/${business.slug}`
      : `/${business.slug}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback
    }
  };

  const handleDownloadQr = () => {
    const canvas = qrWrapperRef.current?.querySelector('canvas');
    if (!canvas) return;

    const padding = 32;
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = canvas.width + padding * 2;
    exportCanvas.height = canvas.height + padding * 2;
    const ctx = exportCanvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
    ctx.drawImage(canvas, padding, padding);

    const pngUrl = exportCanvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = `qr-${business.slug}.png`;
    a.click();
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      <div className="no-print">
        <h2 className="text-xl sm:text-2xl font-bold text-white">
          Mi enlace público y código QR
        </h2>
        <p className="text-sm text-[#8b9bb4] mt-0.5">
          Comparte este enlace en tus redes sociales o imprime el código QR para tu local.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Tarjeta del enlace */}
        <div className="lg:col-span-6 bg-[#11141e] border border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-5 no-print">
          <div>
            <p className="font-mono text-xs font-bold text-[#a5b4fc]">TU ENLACE DE RESERVAS</p>
            <div className="mt-2 p-3.5 bg-[#090b10] border border-white/[0.08] rounded-lg font-mono text-sm text-white break-all">
              {publicUrl}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={handleCopy}
              className="flex-1 min-h-[46px] px-4 py-2.5 bg-[#6366f1] hover:bg-[#4f46e5] text-white text-sm font-semibold rounded-lg shadow-[0_4px_16px_rgba(99,102,241,0.25)] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4" />
                  ¡Enlace copiado!
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  Copiar enlace
                </>
              )}
            </button>

            <Link
              to={`/${business.slug}`}
              className="flex-1 min-h-[46px] px-4 py-2.5 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-2 transition-colors"
            >
              <ExternalLink className="w-4 h-4" />
              Abrir página pública
            </Link>
          </div>
        </div>

        {/* Tarjeta QR descargable e imprimible */}
        <div className="lg:col-span-6 bg-[#11141e] border border-white/[0.08] rounded-2xl p-6 sm:p-8 flex flex-col items-center text-center space-y-5 print-only-qr">
          <div>
            <h3 className="text-xl font-bold text-white font-display">{business.name}</h3>
            <p className="text-sm text-[#8b9bb4] mt-1">
              Escanea el código QR con la cámara de tu celular para reservar tu cita
            </p>
          </div>

          <div
            ref={qrWrapperRef}
            className="p-4 bg-white rounded-2xl inline-block shadow-md"
          >
            <QRCodeCanvas
              value={publicUrl}
              size={220}
              level="H"
              bgColor="#FFFFFF"
              fgColor="#090a0f"
            />
          </div>

          <p className="font-mono text-xs text-[#a5b4fc] break-all">{publicUrl}</p>

          <div className="w-full flex flex-col sm:flex-row gap-3 pt-2 no-print">
            <button
              type="button"
              onClick={handleDownloadQr}
              className="flex-1 min-h-[46px] px-4 py-2.5 bg-[#6366f1] hover:bg-[#4f46e5] text-white text-sm font-semibold rounded-lg shadow-[0_4px_16px_rgba(99,102,241,0.25)] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Descargar QR (PNG)
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="flex-1 min-h-[46px] px-4 py-2.5 bg-[#161b26] border border-white/[0.08] hover:border-white/20 text-white text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Imprimir cartel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
