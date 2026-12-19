const mongoose = require('mongoose');

const store = {
  jobs: [],
  cvs: [],
  evaluations: [],
  rankings: [],
  interviewQuestions: [],
  recruitmentConversations: [],
  feedbacks: [],
};

const getStore = () => {
  // A scan may lose its connection after passing the API guard.
  if (mongoose.connection.readyState !== 1) {
    throw new Error('MongoDB connection lost. Please retry after it reconnects.');
  }
  return store;
};

module.exports = { getStore };
