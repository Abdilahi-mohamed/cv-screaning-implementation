const { applicationFieldsFor } = require('../services/applicationValidation');
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Job = require('../models/Job');
const Company = require('../models/Company');
const SystemSetting = require('../models/SystemSetting');
const { generateId } = require('../utils/helpers');
const { getStore } = require('../data/store');

const useMemory = () => mongoose.connection.readyState !== 1;

const createJob = async (req, res) => {
  try {
    const {
      title,
      description,
      location,
      job_type,
      responsibilities,
      required_skills,
      required_qualifications,
      required_experience,
      education_requirements,
      other_requirements,
      rubric,
      brand_color,
      application_fields,
      status,
    } = req.body;

    if (!title || !description) {
      return res.status(400).json({ message: 'Job title and description are required.' });
    }

    const safeRubric = {
      must_have: Array.isArray(rubric?.must_have) ? rubric.must_have : required_skills || [],
      nice_to_have: Array.isArray(rubric?.nice_to_have) ? rubric.nice_to_have : [],
      weights: {
        skills: Number(rubric?.weights?.skills ?? 40),
        experience: Number(rubric?.weights?.experience ?? 30),
        education: Number(rubric?.weights?.education ?? 15),
        communication: Number(rubric?.weights?.communication ?? 15),
      },
    };

    const jobId = generateId('job');
    const applicationLink = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/apply/${jobId}`;
    const settings = useMemory() ? null : await SystemSetting.findOne({ key: 'platform' }).select('default_brand_color');
    const defaultBrandColor = settings?.default_brand_color || '#2f2dd6';

    const jobRecord = {
      job_id: jobId,
      company_id: req.user.company_id,
      title,
      description,
      location: String(location || '').trim(),
      job_type: job_type || 'Full time',
      responsibilities: responsibilities || '',
      company_name: req.company.name,
      brand_color: /^#[0-9a-f]{6}$/i.test(brand_color) ? brand_color : defaultBrandColor,
      application_fields_configured: Array.isArray(application_fields),
      application_fields: Array.isArray(application_fields) ? application_fields : [],
      required_skills: required_skills || [],
      required_qualifications: required_qualifications || [],
      required_experience: required_experience || '',
      education_requirements: education_requirements || [],
      other_requirements: other_requirements || [],
      application_link: applicationLink,
      rubric: safeRubric,
      status: status === 'draft' ? 'draft' : 'active',
      created_at: new Date().toISOString(),
      created_by: req.user.username,
    };

    if (useMemory()) {
      getStore().jobs.unshift(jobRecord);
      return res.status(201).json({ job_id: jobRecord.job_id, status: 'created', application_link: applicationLink, job: jobRecord });
    }

    const job = await Job.create({
      ...jobRecord,
      rubric: safeRubric,
    });

    return res.status(201).json({ job_id: job.job_id, status: 'created', application_link: job.application_link, job });
  } catch (error) {
    return res.status(500).json({ message: error.message || 'Unable to create job.' });
  }
};

const updateJob = async (req, res) => {
  try {
    const { id } = req.params;
    const job = useMemory()
      ? getStore().jobs.find((item) => item.job_id === id)
      : await Job.findOne({ job_id: id });
    if (!job) return res.status(404).json({ message: 'Job not found.' });

    const {
      title,
      description,
      location,
      job_type,
      responsibilities,
      required_skills,
      required_qualifications,
      required_experience,
      education_requirements,
      other_requirements,
      rubric,
      brand_color,
      application_fields,
      status,
    } = req.body;

    Object.assign(job, {
      title,
      description,
      location: String(location || '').trim(),
      job_type: job_type || job.job_type || 'Full time',
      responsibilities: responsibilities || '',
      required_skills: required_skills || [],
      required_qualifications: required_qualifications || [],
      required_experience: required_experience || '',
      education_requirements: education_requirements || [],
      other_requirements: other_requirements || [],
      rubric: rubric || job.rubric,
      company_name: req.company.name,
      brand_color: /^#[0-9a-f]{6}$/i.test(brand_color) ? brand_color : job.brand_color,
      application_fields_configured: Array.isArray(application_fields),
      application_fields: Array.isArray(application_fields) ? application_fields : [],
      status: status || job.status || 'active',
    });

    if (!useMemory()) await job.save();
    return res.json({ job_id: job.job_id, status: 'updated', job });
  } catch (error) {
    return res.status(500).json({ message: error.message || 'Unable to update job.' });
  }
};

const getJobs = async (req, res) => {
  try {
    if (useMemory()) {
      return res.json(getStore().jobs
        .filter((item) => item.company_id === req.user.company_id)
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at)));
    }

    const jobs = await Job.find({ company_id: req.user.company_id }).sort({ created_at: -1 }).lean();
    for (const job of jobs) job.application_fields = applicationFieldsFor(job);
    return res.json(jobs);
  } catch (error) {
    return res.status(500).json({ message: error.message || 'Unable to fetch jobs.' });
  }
};

const getJobById = async (req, res) => {
  try {
    const { id } = req.params;
    const job = useMemory() ? getStore().jobs.find((item) => item.job_id === id) : await Job.findOne({ job_id: id });

    if (!job) {
      return res.status(404).json({ message: 'Job not found.' });
    }
    const canManageJob = req.user?.role === 'owner'
      || (req.user?.role === 'hr'
        && job.company_id === req.user.company_id
        && req.user.permissions?.includes('jobs:manage'));
    if (job.status === 'draft' && !canManageJob) {
      return res.status(404).json({ message: 'Job not found.' });
    }

    if (job.company_id) {
      const company = useMemory()
        ? null
        : await Company.findOne({ company_id: job.company_id }).select('status');
      if (!useMemory() && (!company || company.status !== 'active')) {
        return res.status(404).json({ message: 'Job not found.' });
      }
    }
    job.application_fields = applicationFieldsFor(job);
    if (canManageJob) {
      return res.json(job);
    }
    const {
      job_id,
      title,
      description,
      responsibilities,
      location,
      job_type,
      image_url,
      company_name,
      brand_color,
      brand_logo_url,
      application_fields,
      application_link,
      required_skills,
      required_qualifications,
      required_experience,
      education_requirements,
      other_requirements,
      status,
    } = job;
    return res.json({
      job_id,
      title,
      description,
      responsibilities,
      location,
      job_type,
      image_url,
      company_name,
      brand_color,
      brand_logo_url,
      application_fields,
      application_link,
      required_skills,
      required_qualifications,
      required_experience,
      education_requirements,
      other_requirements,
      status,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message || 'Unable to fetch job.' });
  }
};

const updateJobImage = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'Please select an image to upload.' });
    const job = useMemory()
      ? getStore().jobs.find((item) => item.job_id === req.params.id)
      : await Job.findOne({ job_id: req.params.id });
    if (!job) return res.status(404).json({ message: 'Job not found.' });

    const extension = path.extname(req.file.originalname || '').toLowerCase();
    if (!['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(extension)) {
      return res.status(400).json({ message: 'Please upload a JPEG, PNG, WebP, or GIF image.' });
    }
    const fileName = `${crypto.randomUUID()}${extension}`;
    const uploadDirectory = path.join(__dirname, '..', 'uploads');
    await fs.promises.mkdir(uploadDirectory, { recursive: true });
    await fs.promises.writeFile(path.join(uploadDirectory, fileName), req.file.buffer);
    const imageUrl = `/uploads/${fileName}`;

    if (useMemory()) {
      job.image_url = imageUrl;
    } else {
      job.image_url = imageUrl;
      await job.save();
    }
    return res.json({ job_id: job.job_id, image_url: imageUrl });
  } catch (error) {
    return res.status(500).json({ message: error.message || 'Unable to save job image.' });
  }
};

const updateBrandLogo = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'Please select a logo to upload.' });
    const job = useMemory()
      ? getStore().jobs.find((item) => item.job_id === req.params.id)
      : await Job.findOne({ job_id: req.params.id });
    if (!job) return res.status(404).json({ message: 'Job not found.' });

    const extension = path.extname(req.file.originalname || '').toLowerCase();
    if (!['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(extension)) {
      return res.status(400).json({ message: 'Please upload a JPEG, PNG, WebP, or GIF logo.' });
    }
    const fileName = `${crypto.randomUUID()}${extension}`;
    const uploadDirectory = path.join(__dirname, '..', 'uploads');
    await fs.promises.mkdir(uploadDirectory, { recursive: true });
    await fs.promises.writeFile(path.join(uploadDirectory, fileName), req.file.buffer);
    job.brand_logo_url = `/uploads/${fileName}`;
    if (!useMemory()) await job.save();
    return res.json({ job_id: job.job_id, brand_logo_url: job.brand_logo_url });
  } catch (error) {
    return res.status(500).json({ message: error.message || 'Unable to save company logo.' });
  }
};

module.exports = { createJob, updateJob, getJobs, getJobById, updateJobImage, updateBrandLogo };
