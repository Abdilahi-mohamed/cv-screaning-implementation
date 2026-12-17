const { criterionMatches } = require('./openRouterService');
const getRequirements = (job) => ({
  ...(job.rubric?.toObject?.() || job.rubric || {}),
  job_title: job.title,
  must_have: job.rubric?.must_have?.length ? job.rubric.must_have : job.required_skills || [],
  required_skills: job.required_skills || [],
  required_qualifications: job.required_qualifications || [],
  required_experience: job.required_experience || '',
  education_requirements: job.education_requirements || [],
  other_requirements: job.other_requirements || [],
  responsibilities: job.responsibilities || job.description || '',
  experience_requirements: job.required_experience ? [job.required_experience] : [],
});

const analyzeRequirements = (cvText, requirements) => {
  const criteria = [...new Set([
    ...(requirements.must_have || []),
    ...(requirements.required_skills || []),
    ...(requirements.required_qualifications || []),
    ...(requirements.education_requirements || []),
    ...(requirements.other_requirements || []),
    ...(requirements.experience_requirements || []),
  ].map((criterion) => String(criterion).trim()).filter(Boolean))];
  const matched = criteria.filter((criterion) => criterionMatches(cvText, criterion));
  return {
    matched_requirements: matched,
    missing_requirements: criteria.filter((criterion) => !matched.includes(criterion)),
  };
};

module.exports = {getRequirements, analyzeRequirements};
