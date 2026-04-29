import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import collegesData from './data/colleges.json';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// ─── Types ────────────────────────────────────────────────────────────────────
interface Review {
  author: string;
  rating: number;
  text: string;
  year: string;
}

interface College {
  id: number;
  name: string;
  shortName: string;
  location: string;
  city: string;
  state: string;
  type: string;
  logo: string;
  established: number;
  rating: number;
  totalReviews: number;
  fees: number;
  feesDisplay: string;
  courses: string[];
  topCourse: string;
  placementPercent: number;
  avgPackage: number;
  avgPackageDisplay: string;
  highestPackage: number;
  highestPackageDisplay: string;
  topRecruiters: string[];
  naacGrade: string;
  nirfRank: number;
  examAccepted: string[];
  minRank: number;
  maxRank: number;
  image: string;
  about: string;
  facilities: string[];
  reviews: Review[];
}

const colleges = collegesData as College[];

// ─── Health Check ─────────────────────────────────────────────────────────────
app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', colleges: colleges.length, timestamp: new Date().toISOString() });
});

// ─── GET /api/filters/options ─────────────────────────────────────────────────
app.get('/api/filters/options', (_req: Request, res: Response) => {
  const states = [...new Set(colleges.map(c => c.state))].sort();
  const types = [...new Set(colleges.map(c => c.type))].sort();
  const courses = [...new Set(colleges.flatMap(c => c.courses))].sort();
  res.json({ states, types, courses });
});

// ─── GET /api/colleges ────────────────────────────────────────────────────────
app.get('/api/colleges', (req: Request, res: Response) => {
  const {
    search = '',
    state = 'all',
    type = 'all',
    course = 'all',
    sort = 'nirf',
    page = '1',
    limit = '9',
  } = req.query as Record<string, string>;

  let result = [...colleges];

  // Filters
  if (search) {
    const q = search.toLowerCase();
    result = result.filter(c =>
      c.name.toLowerCase().includes(q) ||
      c.shortName.toLowerCase().includes(q) ||
      c.city.toLowerCase().includes(q) ||
      c.state.toLowerCase().includes(q)
    );
  }
  if (state !== 'all') result = result.filter(c => c.state === state);
  if (type !== 'all') result = result.filter(c => c.type === type);
  if (course !== 'all') result = result.filter(c => c.courses.includes(course));

  // Sort
  switch (sort) {
    case 'nirf':      result.sort((a, b) => a.nirfRank - b.nirfRank); break;
    case 'rating':    result.sort((a, b) => b.rating - a.rating); break;
    case 'placement': result.sort((a, b) => b.placementPercent - a.placementPercent); break;
    case 'fees_asc':  result.sort((a, b) => a.fees - b.fees); break;
    case 'fees_desc': result.sort((a, b) => b.fees - a.fees); break;
  }

  const total = result.length;
  const pageNum = parseInt(page);
  const limitNum = parseInt(limit);
  const totalPages = Math.ceil(total / limitNum);
  const paginated = result.slice((pageNum - 1) * limitNum, pageNum * limitNum);

  res.json({
    colleges: paginated,
    total,
    page: pageNum,
    totalPages,
    hasMore: pageNum < totalPages,
  });
});

// ─── GET /api/colleges/:id ────────────────────────────────────────────────────
app.get('/api/colleges/:id', (req: Request, res: Response) => {
  const college = colleges.find(c => c.id === parseInt(req.params.id));
  if (!college) {
    res.status(404).json({ error: 'College not found' });
    return;
  }
  res.json(college);
});

// ─── POST /api/compare ────────────────────────────────────────────────────────
app.post('/api/compare', (req: Request, res: Response) => {
  const { ids } = req.body as { ids: number[] };
  if (!ids || !Array.isArray(ids) || ids.length < 2) {
    res.status(400).json({ error: 'Provide 2–3 college ids' });
    return;
  }
  const result = ids.slice(0, 3).map(id => colleges.find(c => c.id === id)).filter(Boolean);
  res.json(result);
});

// ─── GET /api/predict ─────────────────────────────────────────────────────────
app.get('/api/predict', (req: Request, res: Response) => {
  const { exam, rank } = req.query as { exam: string; rank: string };
  if (!exam || !rank) {
    res.status(400).json({ error: 'exam and rank are required' });
    return;
  }
  const rankNum = parseInt(rank);
  if (isNaN(rankNum) || rankNum < 1) {
    res.status(400).json({ error: 'Invalid rank' });
    return;
  }

  const examUpper = exam.toUpperCase();

  // Find colleges that accept this exam
  const accepting = colleges.filter(c =>
    c.examAccepted.some(e => e.toUpperCase().includes(examUpper) || examUpper.includes(e.toUpperCase()))
  );

  // Eligible: rank within cutoff range
  const eligible = accepting.filter(c => rankNum >= c.minRank && rankNum <= c.maxRank);

  // Reach: rank slightly above cutoff (within 30%)
  const reach = accepting.filter(c => {
    const buffer = c.maxRank * 0.3;
    return rankNum > c.maxRank && rankNum <= c.maxRank + buffer;
  }).filter(c => !eligible.includes(c));

  // Sort both by NIRF rank
  eligible.sort((a, b) => a.nirfRank - b.nirfRank);
  reach.sort((a, b) => a.nirfRank - b.nirfRank);

  res.json({
    exam: examUpper,
    rank: rankNum,
    eligible,
    reach,
    total: eligible.length + reach.length,
  });
});

// ─── Start ─────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`✅  CampusIQ API running on http://localhost:${PORT}`);
  console.log(`📦  Loaded ${colleges.length} colleges`);
});

export default app;
