const fs = require('node:fs');
const { pipeline } = require('node:stream/promises');
const mongoose = require('mongoose');

const bucket = () => new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'uploads' });

async function removeUpload(filename) {
  const storage = bucket();
  for await (const file of storage.find({ filename })) await storage.delete(file._id);
}

async function storeUploads(files, saveRecord) {
  const storage = bucket();
  const ids = [];
  try {
    for (const file of files) {
      const output = storage.openUploadStream(file.filename);
      ids.push(output.id);
      await pipeline(file.buffer ? [file.buffer] : fs.createReadStream(file.path), output);
    }
    return await saveRecord();
  } catch (error) {
    await Promise.allSettled(ids.map(id => storage.delete(id)));
    throw error;
  } finally {
    await Promise.allSettled(files.filter(file => file.path).map(file => fs.promises.unlink(file.path)));
  }
}

// Call only after checking the owning company or public job reference.
async function sendUpload(res, filename, legacyPath) {
  const storage = bucket();
  const file = await storage.find({ filename }).limit(1).next();
  if (!file) {
    try {
      await fs.promises.access(legacyPath, fs.constants.R_OK);
    } catch (error) {
      if (error.code === 'ENOENT') return res.status(404).end();
      throw error;
    }
    return res.sendFile(legacyPath);
  }
  res.type(filename.slice(filename.lastIndexOf('.')));
  res.set('Content-Length', String(file.length));
  return pipeline(storage.openDownloadStream(file._id), res);
}

module.exports = { storeUploads, removeUpload, sendUpload };
