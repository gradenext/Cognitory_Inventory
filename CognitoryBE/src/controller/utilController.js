import fs from "fs/promises";
import { upload } from "../utils/upload.js";
import handleError from "../helper/handleError.js";
import handleSuccess from "../helper/handleSuccess.js";
import { v4 as uuidv4 } from "uuid";

export const uploadFiles = async (req, res) => {
  try {
    if (!req.files || !req.files.file) {
      return handleError(res, {}, "No file uploaded", 400);
    }

    const baseUUID = req.body?.uuid || uuidv4();
    const files = Array.isArray(req.files.file)
      ? req.files.file
      : [req.files.file];

    const results = await Promise.all(
      files.map(async (file, index) => {
        const suffix = `-${index + 1}`;
        const publicId = `${baseUUID}${files.length > 1 ? suffix : ""}`;

        // Upload and cleanup
        const result = await upload(file.tempFilePath, publicId);

        await fs.unlink(file.tempFilePath);

        return result.secure_url;
      })
    );

    return handleSuccess(
      res,
      {
        urls: results,
        uuid: baseUUID,
      },
      "File upload successful",
      200
    );
  } catch (error) {
    console.error("Upload Error:", error);
    return handleError(res, error, "File upload failed", 500);
  }
};

// Question images are stored by GradeNext, which only accepts them with the
// shared sync secret, so the browser cannot call it directly.
export const uploadQuestionImages = async (req, res) => {
  const images = req.files?.images ? [req.files.images].flat() : [];
  try {
    if (!images.length) {
      return handleError(res, {}, "No images uploaded", 400);
    }
    const { GRADENEXT_API_URL, GRADENEXT_SYNC_SECRET } = process.env;
    if (!GRADENEXT_API_URL || !GRADENEXT_SYNC_SECRET) {
      return handleError(res, {}, "GradeNext upload is not configured", 500);
    }

    const form = new FormData();
    for (const image of images) {
      // readFile + Blob works on Node 18; fs.openAsBlob does not exist there.
      const blob = new Blob([await fs.readFile(image.tempFilePath)], { type: image.mimetype });
      form.append("images", blob, image.name);
    }

    const response = await fetch(`${GRADENEXT_API_URL}/api/upload-images/`, {
      method: "POST",
      headers: { "X-Sync-Secret": GRADENEXT_SYNC_SECRET },
      body: form,
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error("GradeNext image upload failed:", response.status, body);
      return handleError(res, body, "Image upload failed", 502);
    }
    // Same shape the browser got from GradeNext before: image_id, image_urls.
    return res.status(200).json(body);
  } catch (error) {
    console.error("uploadQuestionImages error:", error);
    return handleError(res, {}, "Image upload failed", 500);
  } finally {
    await Promise.all(images.map((i) => fs.unlink(i.tempFilePath).catch(() => {})));
  }
};
