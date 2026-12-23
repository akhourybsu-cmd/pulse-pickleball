import { useEffect, useState } from 'react';
import { Download, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

interface ImageLightboxProps {
  src: string | null;
  alt?: string;
  onClose: () => void;
}

const control = 'h-11 w-11 rounded-full bg-white/10 text-white hover:bg-white/20 hover:text-white';

export function ImageLightbox({ src, alt = '', onClose }: ImageLightboxProps) {
  // Keep the image in place between clearing the selection and portal unmount.
  const [lastImage, setLastImage] = useState(src);
  useEffect(() => {
    if (src) setLastImage(src);
  }, [src]);
  const image = src || lastImage;
  const canOpen = image && /^(https?:\/\/|blob:|\/)/i.test(image);

  return (
    <Dialog open={!!src} onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent
        aria-describedby={undefined}
        onCloseAutoFocus={() => setLastImage(null)}
        onClick={event => { if (event.target === event.currentTarget) onClose(); }}
        className="h-dvh max-h-none w-full max-w-none grid-rows-[minmax(0,1fr)] place-items-center rounded-none border-0 bg-black/85 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[calc(4rem+env(safe-area-inset-top))] text-white [&>button]:right-3 [&>button]:top-[calc(0.5rem+env(safe-area-inset-top))] [&>button]:bg-white/10 [&>button]:text-white [&>button]:hover:bg-white/20"
      >
        <DialogTitle className="sr-only">{alt || 'Shared image'}</DialogTitle>
        {image && <img src={image} alt={alt} className="max-h-full min-h-0 max-w-full rounded-lg object-contain" />}
        {canOpen && (
          <div className="absolute right-16 top-[calc(0.5rem+env(safe-area-inset-top))] flex gap-2">
            <Button variant="ghost" size="icon" className={control} asChild>
              <a href={image} target="_blank" rel="noopener noreferrer" aria-label="Open original image">
                <ExternalLink aria-hidden />
              </a>
            </Button>
            <Button variant="ghost" size="icon" className={control} asChild>
              <a href={image} download="pulse-image" target="_blank" rel="noopener noreferrer" aria-label="Download image">
                <Download aria-hidden />
              </a>
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
