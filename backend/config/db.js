const mongoose = require('mongoose');

function databaseConfig(env) {
  const hosted = env.RENDER === 'true' || env.NODE_ENV === 'production';
  const uri = env.MONGODB_URI?.trim() || env.MONGO_URI?.trim();
  if (hosted && !uri) {
    throw new Error('Set MONGODB_URI to a reachable MongoDB database in the backend environment.');
  }
  const mongoUri = uri || 'mongodb://127.0.0.1:27017/cvevolution';
  if (!/^mongodb(\+srv)?:\/\//i.test(mongoUri)) {
    throw new Error('MONGODB_URI must start with mongodb:// or mongodb+srv://.');
  }
  try {
    new mongoose.mongo.MongoClient(mongoUri);
  } catch {
    throw new Error('Invalid MONGODB_URI. Check the host, credentials, @ separator and URL encoding.');
  }
  const [hosts, database] = mongoUri.split('://')[1].split('?')[0].split('/');
  if (hosted && /(^|,)(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(,|$)/i.test(hosts.split('@').pop())) {
    throw new Error('MONGODB_URI points to localhost. Use the remote MongoDB connection string on the deployed backend.');
  }
  return {
    mongoUri,
    options: { serverSelectionTimeoutMS: hosted ? 15000 : 5000, ...(!database && { dbName: 'cvevolution' }) },
  };
}

const connectDB = async () => {
  const {mongoUri, options} = databaseConfig(process.env);
  await mongoose.connect(mongoUri, options);

  const conversations = mongoose.connection.collection('recruitmentconversations');
  const existingIndexes = await conversations.indexes().catch((error) => {
    if (error.code === 26 || error.codeName === 'NamespaceNotFound') return [];
    throw error;
  });
  const legacyUniqueIndex = existingIndexes.find((index) =>
    index.unique
    && index.key?.job_id === 1
    && index.key?.candidate_id === 1
    && Object.keys(index.key).length === 2);
  if (legacyUniqueIndex) await conversations.dropIndex(legacyUniqueIndex.name);

  const users = mongoose.connection.collection('users');
  const userIndexes = await users.indexes().catch((error) => {
    if (error.code === 26 || error.codeName === 'NamespaceNotFound') return [];
    throw error;
  });
  const singleOwnerIndex = userIndexes.find((index) =>
    index.unique
    && index.key?.role === 1
    && index.partialFilterExpression?.role === 'owner');
  if (singleOwnerIndex) await users.dropIndex(singleOwnerIndex.name);
  if (!(await users.countDocuments({ role: 'owner', is_primary_owner: true }))) {
    await users.updateOne({ role: 'owner' }, { $set: { is_primary_owner: true } });
  }
  await users.createIndex(
    { is_primary_owner: 1 },
    { unique: true, partialFilterExpression: { is_primary_owner: true } },
  );

  console.log('MongoDB connected successfully');
};

module.exports = connectDB;
module.exports.databaseConfig = databaseConfig;
