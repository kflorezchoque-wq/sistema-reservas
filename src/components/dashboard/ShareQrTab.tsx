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
        <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
          Mi enlace público y código QR
        </h2>
        <p className="text-sm text-slate-600 mt-0.5">
          Comparte este enlace en tus redes sociales o imprime el código QR para tu local.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Tarjeta del enlace */}
        <div className="lg:col-span-6 bg-white border border-slate-200/80 shadow-md rounded-2xl p-5 sm:p-6 space-y-5 no-print">
          <div>
            <p className="text-xs font-semibold text-indigo-600">Tu enlace de reservas</p>
            <div className="mt-2 p-3.5 bg-indigo-50/50 border border-indigo-100 rounded-xl font-mono text-sm text-slate-900 break-all">
              {publicUrl}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={handleCopy}
              className="flex-1 min-h-[46px] px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl shadow-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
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
              className="flex-1 min-h-[46px] px-4 py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors"
            >
              <ExternalLink className="w-4 h-4" />
              Abrir página pública
            </Link>
          </div>
        </div>

        {/* Tarjeta QR descargable e imprimible */}
        <div className="lg:col-span-6 bg-white border border-slate-200/80 shadow-md rounded-2xl p-6 sm:p-8 flex flex-col items-center text-center space-y-5 print-only-qr">
          <div>
            <h3 className="text-xl font-bold text-slate-900 font-display">{business.name}</h3>
            <p className="text-sm text-slate-600 mt-1">
              Escanea el código QR con la cámara de tu celular para reservar tu cita
            </p>
          </div>

          <div
            ref={qrWrapperRef}
            className="p-4 bg-white border border-indigo-100 shadow-xs rounded-2xl inline-block"
          >
            <QRCodeCanvas
              value={publicUrl}
              size={220}
              level="H"
              bgColor="#FFFFFF"
              fgColor="#1E1B4B"
            />
          </div>

          <p className="font-mono text-xs text-indigo-600 break-all">{publicUrl}</p>

          <div className="w-full flex flex-col sm:flex-row gap-3 pt-2 no-print">
            <button
              type="button"
              onClick={handleDownloadQr}
              className="flex-1 min-h-[46px] px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl shadow-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Descargar QR (PNG)
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="flex-1 min-h-[46px] px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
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
