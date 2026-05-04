import type { ImageCanvasEdits } from '../drops/ImageCanvasEditor';
import { tryRasterizeStudioEdit } from '../../lib/dropImageCanvasRasterize';
import { exportDropImageWithEdits } from '../../lib/dropImageEditExport';
import { uploadPreparedJpeg } from '../../lib/imageSend';

/** Export studio / crop edits and upload as a new chat image (R2). */
export async function uploadChatImageAfterEdits(imageUri: string, edits: ImageCanvasEdits) {
  const flat = await tryRasterizeStudioEdit(imageUri, edits);
  const exported =
    flat ??
    (await exportDropImageWithEdits(imageUri, {
      crop: edits.crop,
      rotation: edits.rotation,
    }));
  return uploadPreparedJpeg(exported.uri, exported.width, exported.height, {
    progressLabel: flat ? 'Saving edit' : 'Saving crop',
  });
}
