import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { withAuthDeadline } from '@/lib/authDeadline';
import { prepareImageForUpload, type ImageFit, type PreparedImage } from '@/lib/images/prepareImageUpload';

export function useSetupPhoto(id: string) {
  const [photo, setPhoto] = useState<{ file: File; image: PreparedImage; url?: string }>();
  const [preview, setPreview] = useState('');
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState('');
  const [fit, setFit] = useState<ImageFit>('contain');
  useEffect(() => {
    if (!photo) {
      setPreview('');
      return;
    }
    const url = URL.createObjectURL(photo.image.blob);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  async function choose(file?: File, mode = fit) {
    setError('');
    if (!file) {
      setPhoto(undefined);
      return;
    }
    setPreparing(true);
    try {
      const image = await prepareImageForUpload(file, {
        maxInputMB: 12,
        maxOutputMB: 5,
        maxDimension: 1024,
        minWidth: 320,
        minHeight: 320,
        quality: 0.92,
        squareFit: mode,
      });
      setPhoto({ file, image });
      setFit(mode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Choose a different photo.');
    } finally {
      setPreparing(false);
    }
  }

  // Only upload on Save. Reuse the upload if the following profile write fails.
  const upload =
    photo &&
    (async () => {
      if (photo.url) return photo.url;
      const avatars = supabase.storage.from('avatars');
      const path = id + '/' + crypto.randomUUID() + '.' + photo.image.extension;
      const { error } = await withAuthDeadline(
        () =>
          avatars.upload(path, photo.image.blob, {
            contentType: photo.image.blob.type,
            cacheControl: '31536000',
          }),
        30000
      );
      if (error) throw error;
      const url = avatars.getPublicUrl(path).data.publicUrl;
      setPhoto({ ...photo, url });
      return url;
    });

  return {
    preview,
    preparing,
    error,
    fit,
    choose,
    upload,
    toggleFit: () => choose(photo?.file, fit === 'contain' ? 'cover' : 'contain'),
  };
}
