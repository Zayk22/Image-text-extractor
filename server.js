const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { GoogleGenerativeAI } = require('@google/generative-ai');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// Initialize Gemini (won't be used in mock mode, but still loaded)
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// Multer configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/');
  },
  filename: (req, file, cb) => {
    const uniqueName = Date.now() + '-' + file.originalname;
    cb(null, uniqueName);
  }
});

const upload = multer({
  storage: storage,
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|webp/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    if (extname && mimetype) {
      cb(null, true);
    } else {
      cb(new Error('Only image files (jpeg, jpg, png, gif, webp) are allowed.'));
    }
  }
});

// Test route
app.get('/', (req, res) => {
  res.send('Zay’s Image Text Extractor backend is running!');
});

// Image upload + text extraction (mock mode or real AI)
app.post('/api/extract-text', upload.single('image'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No image file provided.' });
  }

  try {
    const imagePath = req.file.path;

    // Check if we're in mock mode
    if (process.env.USE_MOCK_EXTRACTION === 'true' || !process.env.GEMINI_API_KEY) {
      // Simulate a short delay like a real API call
      await new Promise(resolve => setTimeout(resolve, 800));

      // Delete the uploaded file
      if (fs.existsSync(imagePath)) {
        fs.unlinkSync(imagePath);
      }

      // Return fake extracted text
      return res.json({
        text: 'Hello! This is mock extracted text.\nIt looks like the image contained these words.\n- Line one\n- Line two\n- Line three'
      });
    }

    // --- Real Gemini extraction (only runs if mock is disabled and API key exists) ---
    const imageBuffer = fs.readFileSync(imagePath);
    const base64Image = imageBuffer.toString('base64');
    const mimeType = req.file.mimetype;

    const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });
    const prompt = 'Extract all visible text from this image. Return only the extracted text, nothing else.';
    const imagePart = {
      inlineData: {
        data: base64Image,
        mimeType: mimeType,
      },
    };

    const result = await model.generateContent([prompt, imagePart]);
    const responseText = result.response.text();

    fs.unlinkSync(imagePath);
    res.json({ text: responseText });

  } catch (error) {
    console.error('Error in extraction:', error);
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    res.status(500).json({ error: 'Failed to extract text from the image.' });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`Server is live on http://localhost:${PORT}`);
});