/**
 * Client-side image helpers for uploads (browser only).
 */

const DEFAULT_MAX_EDGE = 1600;
const DEFAULT_QUALITY = 0.82;

/**
 * Resize and re-encode an image file (JPEG by default) so covers stay under
 * LinkedIn's 5 MB limit and don't waste storage bandwidth. Use 'image/webp' to
 * keep transparency.
 * Returns the original file if compression fails or the file is not an image.
 */
export async function compressImageFile(
    file: File,
    maxEdge = DEFAULT_MAX_EDGE,
    quality = DEFAULT_QUALITY,
    type: 'image/jpeg' | 'image/webp' = 'image/jpeg'
): Promise<File> {
    if (typeof window === 'undefined' || !file.type.startsWith('image/')) {
        return file;
    }

    // Skip tiny files already under ~400 KB unless they are huge dimensions
    // (we'll still decode them below only if needed — keep simple path for small JPGs)
    try {
        const bitmap = await createImageBitmap(file);
        const { width, height } = bitmap;

        const scale = Math.min(1, maxEdge / Math.max(width, height));
        const targetW = Math.max(1, Math.round(width * scale));
        const targetH = Math.max(1, Math.round(height * scale));

        // Already small enough and JPEG — skip re-encode
        if (scale === 1 && file.type === 'image/jpeg' && file.size < 400_000) {
            bitmap.close();
            return file;
        }

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            bitmap.close();
            return file;
        }

        ctx.drawImage(bitmap, 0, 0, targetW, targetH);
        bitmap.close();

        const blob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob(resolve, type, quality)
        );

        if (!blob || blob.size >= file.size) {
            // Compression didn't help
            return file;
        }

        const baseName = file.name.replace(/\.[^.]+$/, '') || 'image';
        // Browsers that can't encode the requested type fall back to PNG.
        const ext = blob.type === 'image/jpeg' ? 'jpg' : blob.type.split('/')[1];
        return new File([blob], `${baseName}.${ext}`, { type: blob.type });
    } catch {
        return file;
    }
}

/** Embedded images of ~3 KB and up; smaller ones aren't worth a request. */
const INLINE_IMAGE = /data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]{4000,}/gi;

/**
 * Moves base64 images embedded in markdown to storage and returns the markdown
 * with their URLs. Embedded images would otherwise be sent along with every
 * database query that reads the post's text.
 */
export async function uploadInlineImages(
    markdown: string,
    upload: (file: File) => Promise<string>
): Promise<string> {
    let result = markdown;
    for (const dataUrl of new Set(markdown.match(INLINE_IMAGE) ?? [])) {
        const blob = await (await fetch(dataUrl)).blob();
        const ext = blob.type.split('/')[1].replace(/\+.*$/, '');
        const file = new File([blob], `image.${ext}`, { type: blob.type });
        // Re-encoding would drop a GIF's animation and rasterize an SVG.
        const reencode = ext !== 'gif' && ext !== 'svg';
        const url = await upload(
            reencode ? await compressImageFile(file, undefined, undefined, 'image/webp') : file
        );
        result = result.replaceAll(dataUrl, url);
    }
    return result;
}
