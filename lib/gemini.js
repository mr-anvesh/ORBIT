import { GoogleGenerativeAI } from '@google/generative-ai';

const SYSTEM_PROMPT = `You are an AI emergency dispatch classifier. Analyze the 911 call transcript and provide a structured classification.

You MUST respond with valid JSON only, no markdown, no extra text. Use this exact format:
{
  "classification": "police" | "ambulance" | "fire" | "multiple",
  "severity": "critical" | "high" | "medium" | "low",
  "summary": "Brief 1-2 sentence summary of the emergency",
  "recommendedDispatch": ["police"] | ["ambulance"] | ["fire"] | ["police", "ambulance"] | etc.,
  "estimatedResponseNeeded": "immediate" | "urgent" | "standard",
  "notes": "Any additional relevant details for dispatchers"
}

Classification rules:
- "police": crime, violence, suspicious activity, accidents, domestic disputes
- "ambulance": medical emergency, injury, unconscious person, difficulty breathing
- "fire": fire, smoke, gas leak, explosion, hazmat
- "multiple": situations requiring 2+ services (e.g., car accident with injuries = police + ambulance)

Severity rules:
- "critical": life-threatening, active shooter, structure fire, cardiac arrest
- "high": serious injury, ongoing crime, large fire
- "medium": non-life-threatening injury, property crime already occurred
- "low": noise complaint, minor incident, informational`;

/**
 * Retry wrapper for Gemini API — handles 429 rate limits with exponential backoff.
 */
async function callGeminiWithRetry(model, prompt, maxRetries = 3) {
  let lastError;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const result = await model.generateContent(prompt);
      return result.response.text().trim();
    } catch (error) {
      lastError = error;

      const isRateLimit =
        error?.status === 429 ||
        error?.statusCode === 429 ||
        String(error?.message || '').includes('429') ||
        String(error?.message || '').toLowerCase().includes('resource_exhausted') ||
        String(error?.message || '').toLowerCase().includes('rate limit') ||
        String(error?.message || '').toLowerCase().includes('quota');

      if (isRateLimit && attempt < maxRetries) {
        const waitMs = Math.pow(2, attempt) * 1000; // 2s, 4s, 8s
        console.warn(
          `[Gemini] Rate limited (attempt ${attempt}/${maxRetries}). Retrying in ${waitMs}ms...`
        );
        await new Promise((resolve) => setTimeout(resolve, waitMs));
        continue;
      }

      console.error(`[Gemini] Error on attempt ${attempt}:`, error.message);
      break;
    }
  }

  throw lastError;
}

export async function analyzeEmergency(transcript, location) {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    console.warn('Gemini API key not configured. Returning mock analysis.');
    return {
      classification: 'police',
      severity: 'medium',
      summary:
        'Demo: Emergency call received. AI analysis unavailable — Gemini API key not configured.',
      recommendedDispatch: ['police'],
      estimatedResponseNeeded: 'standard',
      notes:
        'This is a placeholder analysis. Configure GEMINI_API_KEY for real AI classification.',
    };
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({ model: 'gemini-3-flash-preview' });

  const locationStr = location
    ? `Caller location: Latitude ${location.lat}, Longitude ${location.lng}${
        location.address ? `, Address: ${location.address}` : ''
      }`
    : 'Caller location: Unknown';

  const prompt = `${SYSTEM_PROMPT}

${locationStr}

911 Call Transcript:
"""
${transcript}
"""

Provide your JSON classification:`;

  try {
    const text = await callGeminiWithRetry(model, prompt);

    // Strip markdown code fences if present
    const jsonStr = text
      .replace(/^```json?\s*\n?/i, '')
      .replace(/\n?```\s*$/i, '')
      .trim();
    const analysis = JSON.parse(jsonStr);

    // Validate required fields
    const validClassifications = ['police', 'ambulance', 'fire', 'multiple'];
    const validSeverities = ['critical', 'high', 'medium', 'low'];

    if (!validClassifications.includes(analysis.classification)) {
      analysis.classification = 'multiple';
    }
    if (!validSeverities.includes(analysis.severity)) {
      analysis.severity = 'medium';
    }
    if (
      !Array.isArray(analysis.recommendedDispatch) ||
      analysis.recommendedDispatch.length === 0
    ) {
      analysis.recommendedDispatch = [
        analysis.classification === 'multiple'
          ? 'police'
          : analysis.classification,
      ];
    }

    return analysis;
  } catch (error) {
    console.error('Gemini analysis error:', error);
    return {
      classification: 'multiple',
      severity: 'high',
      summary: 'AI analysis failed. Manual review required.',
      recommendedDispatch: ['police', 'ambulance'],
      estimatedResponseNeeded: 'urgent',
      notes: `Error during AI analysis: ${error.message}`,
    };
  }
}
