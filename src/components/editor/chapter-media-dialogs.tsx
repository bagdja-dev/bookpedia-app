'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { uploadImage, UploadImageError } from '@/lib/upload-image';

/** Lebar maksimal gambar Chapter setelah dikecilkan di browser (plan §5.1). */
const MAX_IMAGE_WIDTH = 1600;
const SAFE_LINK = /^(https?:\/\/|mailto:)/i;

/**
 * Kecilkan gambar ke lebar ≤ 1600px di browser sebelum upload (hemat
 * storage & kuota pembaca). GIF dibiarkan (animasi hilang bila lewat canvas),
 * begitu juga gambar yang sudah kecil.
 */
async function downscaleImage(file: File): Promise<File> {
  if (file.type === 'image/gif') return file;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap || bitmap.width <= MAX_IMAGE_WIDTH) {
    bitmap?.close();
    return file;
  }
  const scale = MAX_IMAGE_WIDTH / bitmap.width;
  const canvas = document.createElement('canvas');
  canvas.width = MAX_IMAGE_WIDTH;
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const type = file.type === 'image/png' ? 'image/png' : 'image/webp';
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85));
  if (!blob) return file;
  const extension = type === 'image/png' ? 'png' : 'webp';
  return new File([blob], file.name.replace(/\.[^.]+$/, '') + `.${extension}`, { type });
}

interface ImageInsertDialogProps {
  file: File | null;
  onClose: () => void;
  onInsert: (image: { src: string; alt: string }) => void;
}

/** Pratinjau gambar + teks alternatif (wajib), lalu upload dan sisipkan. */
export function ImageInsertDialog({ file, onClose, onInsert }: ImageInsertDialogProps) {
  const [alt, setAlt] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    // Pratinjau lokal untuk file yang baru dipilih; dibersihkan saat file berganti.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPreview(url);
    setAlt('');
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!file || !alt.trim()) return;
    setBusy(true);
    try {
      const prepared = await downscaleImage(file);
      const uploaded = await uploadImage(prepared, 'chapters');
      onInsert({ src: uploaded.url, alt: alt.trim() });
      onClose();
    } catch (cause) {
      toast.error(cause instanceof UploadImageError || cause instanceof Error ? cause.message : 'Gagal mengunggah gambar.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={Boolean(file)} onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Sisipkan gambar</DialogTitle>
            <DialogDescription>Teks alternatif dibacakan pembaca layar dan tampil bila gambar gagal dimuat.</DialogDescription>
          </DialogHeader>
          {preview && (
            // eslint-disable-next-line @next/next/no-img-element -- pratinjau blob lokal
            <img src={preview} alt="" className="max-h-56 w-full rounded-md border object-contain" />
          )}
          <div className="space-y-1.5">
            <Label htmlFor="chapter-image-alt">Teks alternatif</Label>
            <Input
              id="chapter-image-alt"
              value={alt}
              maxLength={250}
              required
              autoFocus
              placeholder="mis. Matriks perbandingan tiga kompetitor"
              onChange={(event) => setAlt(event.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" disabled={busy || !alt.trim()}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {busy ? 'Mengunggah…' : 'Sisipkan'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface TextPromptDialogProps {
  open: boolean;
  title: string;
  description: string;
  label: string;
  initialValue: string;
  placeholder?: string;
  submitLabel: string;
  /** Kembalikan pesan error bila nilai tidak valid. */
  validate?: (value: string) => string | null;
  onClose: () => void;
  onSubmit: (value: string) => void;
}

/** Dialog satu isian — dipakai untuk alamat tautan & ubah teks alternatif gambar. */
export function TextPromptDialog({
  open,
  title,
  description,
  label,
  initialValue,
  placeholder,
  submitLabel,
  validate,
  onClose,
  onSubmit,
}: TextPromptDialogProps) {
  const [value, setValue] = useState(initialValue);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    // Isi ulang nilai awal setiap kali dialog dibuka.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setValue(initialValue);
    setError(null);
  }, [open, initialValue]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = value.trim();
    const problem = validate?.(trimmed) ?? null;
    if (problem) {
      setError(problem);
      return;
    }
    onSubmit(trimmed);
    onClose();
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="chapter-text-prompt">{label}</Label>
            <Input
              id="chapter-text-prompt"
              value={value}
              autoFocus
              placeholder={placeholder}
              aria-invalid={Boolean(error)}
              onChange={(event) => setValue(event.target.value)}
            />
            {error && <p className="text-xs text-destructive">{error}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" disabled={!value.trim()}>
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function validateLinkHref(value: string): string | null {
  return SAFE_LINK.test(value) ? null : 'Alamat harus diawali https://, http://, atau mailto:';
}
