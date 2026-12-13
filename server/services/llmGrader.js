/**
 * LLM Grading Service — Phase 5: Theory/Essay Questions with LLM Grading
 * 
 * Provides configurable essay answer grading via multiple LLM providers:
 * - OpenAI (GPT-4o, GPT-3.5-turbo)
 * - Anthropic Claude
 * - Local model (Ollama, LM Studio)
 * - Fallback: Keyword-based scoring (no API required)
 */

import axios from 'axios';
import dotenv from 'dotenv';

dotenv.config();

// ============================================
// Configuration
// ============================================
const LLM_PROVIDER = process.env.LLM_PROVIDER || 'openai'; // openai, claude, local, keyword
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const CLAUDE_API_KEY = process.env.CLAUDE_API_KEY;
const LOCAL_MODEL_URL = process.env.LOCAL_MODEL_URL || 'http://localhost:11434/api/generate'; // Ollama default
const LOCAL_MODEL_NAME = process.env.LOCAL_MODEL_NAME || 'llama3';

// Grading rubric configuration
const GRADING_CONFIG = {
  maxScore: 100,
  criteria: [
    { name: 'accuracy', weight: 40, description: 'Correctness of the answer' },
    { name: 'completeness', weight: 25, description: 'Coverage of key points' },
    { name: 'clarity', weight: 20, description: 'Clarity and organization of response' },
    { name: 'depth', weight: 15, description: 'Depth of understanding demonstrated' }
  ]
};

// ============================================
// Prompt Templates
// ============================================
const GRADING_PROMPT_TEMPLATE = `You are an expert examiner grading essay answers. Grade the following student answer against the reference answer and rubric.

**Question:** {question}
**Reference Answer (Key Points):** {referenceAnswer}
**Student's Answer:** {studentAnswer}

**Grading Rubric:**
1. Accuracy (40 points): How correct is the answer? Does it address the key concepts?
2. Completeness (25 points): Does the student cover all important aspects of the question?
3. Clarity (20 points): Is the response well-organized and easy to understand?
4. Depth (15 points): Does the student demonstrate deep understanding beyond surface-level knowledge?

**Instructions:**
- Be fair but rigorous
- Award partial credit for partially correct answers
- Consider alternative valid approaches that aren't in the reference answer
- Provide specific feedback on what was done well and what could be improved

**Output Format (JSON only, no markdown):**
{
  "score": <number between 0 and 100>,
  "feedback": "<detailed feedback text>",
  "criteriaBreakdown": {
    "accuracy": <score out of 40>,
    "completeness": <score out of 25>,
    "clarity": <score out of 20>,
    "depth": <score out of 15>
  }
}

Do NOT include any text outside the JSON object.`;

// ============================================
// Keyword-Based Fallback Grading (No API)
// ============================================
const keywordGrader = async ({ question, referenceAnswer, studentAnswer }) => {
  try {
    // Normalize texts for comparison
    const normalizeText = (text) => text.toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter(word => word.length > 2);

    const referenceWords = new Set(normalizeText(referenceAnswer));
    const studentWords = normalizeText(studentAnswer);

    if (studentWords.length === 0) {
      return { score: 0, feedback: 'No answer provided.', criteriaBreakdown: { accuracy: 0, completeness: 0, clarity: 0, depth: 0 } };
    }

    // Calculate keyword overlap
    let matchCount = 0;
    studentWords.forEach(word => {
      if (referenceWords.has(word)) matchCount++;
    });

    const keywordScore = Math.min(100, Math.round((matchCount / referenceWords.size) * 100));

    // Bonus for length (longer answers tend to be more complete)
    const lengthRatio = Math.min(studentAnswer.length / (referenceAnswer.length * 2), 1);
    const lengthBonus = lengthRatio > 0.5 ? 5 : 0;

    // Penalty for very short answers
    const wordCount = studentWords.length;
    const lengthPenalty = wordCount < 5 ? Math.min(30, (5 - wordCount) * 6) : 0;

    const finalScore = Math.max(0, Math.min(100, keywordScore + lengthBonus - lengthPenalty));

    // Generate simple feedback
    let feedback = '';
    if (finalScore >= 80) {
      feedback = 'Excellent answer. You demonstrated strong understanding of the key concepts.';
    } else if (finalScore >= 60) {
      feedback = 'Good answer. You covered most important points but could expand on some areas.';
    } else if (finalScore >= 40) {
      feedback = 'Average answer. Some key points were addressed, but more detail is needed.';
    } else {
      feedback = 'The answer needs significant improvement. Review the key concepts and try to provide more detailed responses.';
    }

    // Calculate criteria breakdown (simplified for keyword method)
    const accuracy = Math.round(finalScore * 0.4);
    const completeness = Math.round(finalScore * 0.25);
    const clarity = wordCount > 10 ? Math.min(20, Math.round(10 + wordCount / 5)) : Math.round(finalScore * 0.2);
    const depth = Math.min(15, Math.round(finalScore * 0.15));

    return {
      score: finalScore,
      feedback,
      criteriaBreakdown: { accuracy, completeness, clarity, depth }
    };
  } catch (error) {
    console.error('Keyword grader error:', error);
    return { score: 0, feedback: 'Error in grading.', criteriaBreakdown: { accuracy: 0, completeness: 0, clarity: 0, depth: 0 } };
  }
};

// ============================================
// OpenAI Grading
// ============================================
const openaiGrader = async ({ question, referenceAnswer, studentAnswer }) => {
  if (!OPENAI_API_KEY) {
    console.warn('OpenAI API key not configured. Falling back to keyword-based grading.');
    return keywordGrader({ question, referenceAnswer, studentAnswer });
  }

  try {
    const prompt = GRADING_PROMPT_TEMPLATE
      .replace('{question}', question)
      .replace('{referenceAnswer}', referenceAnswer || 'No reference answer provided. Grade based on general knowledge.')
      .replace('{studentAnswer}', studentAnswer);

    const response = await axios.post(
      'https://api.openai.com/v1/chat/completions',
      {
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        messages: [
          { role: 'system', content: 'You are an expert examiner. Return ONLY valid JSON.' },
          { role: 'user', content: prompt }
        ],
        temperature: 0.3,
        max_tokens: 1000
      },
      {
        headers: {
          'Authorization': `Bearer ${OPENAI_API_KEY}`,
          'Content-Type': 'application/json'
        }
      }
    );

    const content = response.data.choices[0].message.content;
    
    // Parse JSON from response (handle potential markdown wrapping)
    let parsed;
    try {
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        parsed = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error('No JSON found in response');
      }
    } catch (parseError) {
      console.error('Failed to parse OpenAI response:', content);
      return keywordGrader({ question, referenceAnswer, studentAnswer });
    }

    // Validate and normalize the response
    const score = Math.max(0, Math.min(100, parsed.score || 0));
    
    return {
      score,
      feedback: parsed.feedback || 'No feedback provided.',
      criteriaBreakdown: parsed.criteriaBreakdown || {
        accuracy: Math.round(score * 0.4),
        completeness: Math.round(score * 0.25),
        clarity: Math.round(score * 0.2),
        depth: Math.round(score * 0.15)
      }
    };
  } catch (error) {
    console.error('OpenAI grader error:', error.message);
    return keywordGrader({ question, referenceAnswer, studentAnswer });
  }
};

// ============================================
// Claude Grading
// ============================================
const claudeGrader = async ({ question, referenceAnswer, studentAnswer }) => {
  if (!CLAUDE_API_KEY) {
    console.warn('Claude API key not configured. Falling back to keyword-based grading.');
    return keywordGrader({ question, referenceAnswer, studentAnswer });
  }

  try {
    const prompt = GRADING_PROMPT_TEMPLATE
      .replace('{question}', question)
      .replace('{referenceAnswer}', referenceAnswer || 'No reference answer provided. Grade based on general knowledge.')
      .replace('{studentAnswer}', studentAnswer);

    const response = await axios.post(
      'https://api.anthropic.com/v1/messages',
      {
        model: process.env.CLAUDE_MODEL || 'claude-sonnet-4-20250514',
        max_tokens: 1000,
        system: 'You are an expert examiner. Return ONLY valid JSON.',
        messages: [
          { role: 'user', content: prompt }
        ]
      },
      {
        headers: {
          'x-api-key': CLAUDE_API_KEY,
          'anthropic-version': '2023-06-01',
          'content-type': 'application/json'
        }
      }
    );

    const content = response.data.content[0].text;
    
    // Parse JSON from response
    let parsed;
    try {
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        parsed = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error('No JSON found in response');
      }
    } catch (parseError) {
      console.error('Failed to parse Claude response:', content);
      return keywordGrader({ question, referenceAnswer, studentAnswer });
    }

    const score = Math.max(0, Math.min(100, parsed.score || 0));
    
    return {
      score,
      feedback: parsed.feedback || 'No feedback provided.',
      criteriaBreakdown: parsed.criteriaBreakdown || {
        accuracy: Math.round(score * 0.4),
        completeness: Math.round(score * 0.25),
        clarity: Math.round(score * 0.2),
        depth: Math.round(score * 0.15)
      }
    };
  } catch (error) {
    console.error('Claude grader error:', error.message);
    return keywordGrader({ question, referenceAnswer, studentAnswer });
  }
};

// ============================================
// Local Model Grading (Ollama / LM Studio)
// ============================================
const localModelGrader = async ({ question, referenceAnswer, studentAnswer }) => {
  try {
    const prompt = GRADING_PROMPT_TEMPLATE
      .replace('{question}', question)
      .replace('{referenceAnswer}', referenceAnswer || 'No reference answer provided. Grade based on general knowledge.')
      .replace('{studentAnswer}', studentAnswer);

    // Try Ollama format first
    try {
      const response = await axios.post(LOCAL_MODEL_URL, {
        model: LOCAL_MODEL_NAME,
        prompt: `You are an expert examiner. Return ONLY valid JSON.\n\n${prompt}`,
        stream: false
      });

      let content;
      if (response.data.response) {
        content = response.data.response; // Ollama format
      } else if (response.data.message?.content) {
        content = response.data.message.content; // LM Studio format
      } else {
        throw new Error('Unexpected response format');
      }

      let parsed;
      try {
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          parsed = JSON.parse(jsonMatch[0]);
        } else {
          throw new Error('No JSON found in response');
        }
      } catch (parseError) {
        console.error('Failed to parse local model response:', content);
        return keywordGrader({ question, referenceAnswer, studentAnswer });
      }

      const score = Math.max(0, Math.min(100, parsed.score || 0));
      
      return {
        score,
        feedback: parsed.feedback || 'No feedback provided.',
        criteriaBreakdown: parsed.criteriaBreakdown || {
          accuracy: Math.round(score * 0.4),
          completeness: Math.round(score * 0.25),
          clarity: Math.round(score * 0.2),
          depth: Math.round(score * 0.15)
        }
      };
    } catch (ollamaError) {
      console.warn('Ollama request failed, trying LM Studio format...');
      
      // Try LM Studio format
      const response = await axios.post(LOCAL_MODEL_URL.replace('/api/generate', '/v1/chat/completions'), {
        model: LOCAL_MODEL_NAME,
        messages: [
          { role: 'system', content: 'You are an expert examiner. Return ONLY valid JSON.' },
          { role: 'user', content: prompt }
        ],
        temperature: 0.3,
        max_tokens: 1000
      });

      const content = response.data.choices[0].message.content;
      
      let parsed;
      try {
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          parsed = JSON.parse(jsonMatch[0]);
        } else {
          throw new Error('No JSON found in response');
        }
      } catch (parseError) {
        console.error('Failed to parse LM Studio response:', content);
        return keywordGrader({ question, referenceAnswer, studentAnswer });
      }

      const score = Math.max(0, Math.min(100, parsed.score || 0));
      
      return {
        score,
        feedback: parsed.feedback || 'No feedback provided.',
        criteriaBreakdown: parsed.criteriaBreakdown || {
          accuracy: Math.round(score * 0.4),
          completeness: Math.round(score * 0.25),
          clarity: Math.round(score * 0.2),
          depth: Math.round(score * 0.15)
        }
      };
    }
  } catch (error) {
    console.error('Local model grader error:', error.message);
    return keywordGrader({ question, referenceAnswer, studentAnswer });
  }
};

// ============================================
// Main Grading Function — Router
// ============================================
const gradeEssay = async ({ question, referenceAnswer, studentAnswer }) => {
  if (!studentAnswer || studentAnswer.trim().length === 0) {
    return {
      score: 0,
      feedback: 'No answer provided.',
      criteriaBreakdown: { accuracy: 0, completeness: 0, clarity: 0, depth: 0 }
    };
  }

  switch (LLM_PROVIDER.toLowerCase()) {
    case 'openai':
      return openaiGrader({ question, referenceAnswer, studentAnswer });
    case 'claude':
      return claudeGrader({ question, referenceAnswer, studentAnswer });
    case 'local':
      return localModelGrader({ question, referenceAnswer, studentAnswer });
    case 'keyword':
    default:
      return keywordGrader({ question, referenceAnswer, studentAnswer });
  }
};

// ============================================
// Batch Grading — Grade multiple essay answers at once
// ============================================
const gradeEssayBatch = async (essayAnswers) => {
  const results = [];
  
  for (const answer of essayAnswers) {
    try {
      const gradingResult = await gradeEssay({
        question: answer.question?.text || '',
        referenceAnswer: answer.question?.referenceAnswer || '',
        studentAnswer: answer.studentText
      });

      results.push({
        essayAnswerId: answer.id,
        ...gradingResult
      });
    } catch (error) {
      console.error(`Error grading essay ${answer.id}:`, error);
      results.push({
        essayAnswerId: answer.id,
        score: 0,
        feedback: 'Grading error occurred.',
        criteriaBreakdown: { accuracy: 0, completeness: 0, clarity: 0, depth: 0 }
      });
    }
  }

  return results;
};

// ============================================
// Export
// ============================================
export default {
  gradeEssay,
  gradeEssayBatch,
  keywordGrader,
  openaiGrader,
  claudeGrader,
  localModelGrader,
  GRADING_CONFIG,
  LLM_PROVIDER
};
