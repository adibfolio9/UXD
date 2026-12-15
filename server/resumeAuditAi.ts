import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { PDFDocument } from 'pdf-lib';
import {
  AuditReportContent,
  AuditUserTargets,
  DimensionScoreItem,
  ExtractedResumeProfile,
  ReadinessThresholds,
  ReadinessTier,
  SCORING_DIMENSION_RUBRIC,
  ScoringDimensionKey,
  classifyReadinessTier,
  computeOverallScore,
  normalizeThresholds,
} from '../src/types/resumeAudit';

const PRIMARY_MODEL_ID = 'gemini-4-hydrogen';
const FALLBACK_MODEL_ID = 'gemini-3.1-flash-lite';
const MAX_PDF_BYTES = 15 * 1024 * 1024;
const MAX_PDF_PAGES = 25;

export class ResumeAuditError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'ResumeAuditError';
    this.statusCode = statusCode;
  }
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new ResumeAuditError(
      'GEMINI_API_KEY is not configured. Check your API key in Settings > Secrets.',
      500
    );
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isRetryableOrFallbackError(error: unknown): boolean {
  const errObj = error as { status?: unknown; statusCode?: unknown; message?: unknown };
  const status =
    typeof errObj?.status === 'number'
      ? errObj.status
      : typeof errObj?.statusCode === 'number'
        ? errObj.statusCode
        : 0;
  if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  const msg = String(errObj?.message ?? '');
  return /UNAVAILABLE|high demand|RESOURCE_EXHAUSTED|DEADLINE_EXCEEDED|timeout|fetch failed|ECONNRESET|ETIMEDOUT/i.test(
    msg
  );
}

async function generateWithModelFallback(
  buildRequest: (modelId: string) => Promise<Awaited<ReturnType<GoogleGenAI['models']['generateContent']>>>
): Promise<Awaited<ReturnType<GoogleGenAI['models']['generateContent']>>> {
  const attempts: Array<{ model: string; delayBeforeMs: number }> = [
    { model: PRIMARY_MODEL_ID, delayBeforeMs: 0 },
    { model: PRIMARY_MODEL_ID, delayBeforeMs: 450 },
    { model: FALLBACK_MODEL_ID, delayBeforeMs: 0 },
    { model: FALLBACK_MODEL_ID, delayBeforeMs: 600 },
  ];

  let lastError: unknown;
  for (let i = 0; i < attempts.length; i += 1) {
    const { model, delayBeforeMs } = attempts[i];
    if (delayBeforeMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayBeforeMs));
    }
    try {
      return await buildRequest(model);
    } catch (error) {
      lastError = error;
      if (!isRetryableOrFallbackError(error) || i === attempts.length - 1) {
        throw error;
      }
    }
  }
  throw lastError;
}

function parseGeminiJsonResponse(rawText: string, emptyErrMsg: string, parseErrMsg: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new ResumeAuditError(emptyErrMsg, 502);
  }
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(unfenced) as Record<string, unknown>;
  } catch {
    const firstBrace = unfenced.indexOf('{');
    const lastBrace = unfenced.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        return JSON.parse(unfenced.slice(firstBrace, lastBrace + 1)) as Record<string, unknown>;
      } catch {
        // fall through to error
      }
    }
    throw new ResumeAuditError(parseErrMsg, 502);
  }
}

export async function validateAndInspectPdfBase64(rawBase64: string): Promise<{
  cleanBase64: string;
  byteLength: number;
  pageCount: number;
}> {
  if (typeof rawBase64 !== 'string' || !rawBase64.trim()) {
    throw new ResumeAuditError('Please upload a PDF resume file.', 400);
  }

  const cleanBase64 = rawBase64.replace(/^data:application\/pdf;base64,/i, '').trim();
  if (!/^[A-Za-z0-9+/=\r\n]+$/.test(cleanBase64)) {
    throw new ResumeAuditError('Invalid PDF upload encoding.', 400);
  }

  const buffer = Buffer.from(cleanBase64, 'base64');
  if (buffer.length === 0) {
    throw new ResumeAuditError('The uploaded PDF file is empty.', 400);
  }
  if (buffer.length > MAX_PDF_BYTES) {
    throw new ResumeAuditError(
      'PDF exceeds the 15 MB limit. Please upload a compressed resume PDF.',
      413
    );
  }

  const headerSlice = buffer.subarray(0, 1024).toString('latin1');
  if (!headerSlice.includes('%PDF-')) {
    throw new ResumeAuditError(
      'The uploaded file is not a valid PDF document. Please upload a .pdf file.',
      422
    );
  }

  try {
    const pdfDoc = await PDFDocument.load(buffer, {
      ignoreEncryption: false,
      updateMetadata: false,
    });
    const pageCount = pdfDoc.getPageCount();
    if (pageCount < 1) {
      throw new ResumeAuditError('The uploaded PDF contains zero readable pages.', 422);
    }
    if (pageCount > MAX_PDF_PAGES) {
      throw new ResumeAuditError(
        `This PDF has ${pageCount} pages. Resume audits support up to ${MAX_PDF_PAGES} pages.`,
        422
      );
    }
    return { cleanBase64, byteLength: buffer.length, pageCount };
  } catch (err) {
    if (err instanceof ResumeAuditError) throw err;
    const msg = err instanceof Error ? err.message : String(err);
    if (/encrypt|password/i.test(msg)) {
      throw new ResumeAuditError(
        'This PDF is password-protected or encrypted. Export an unlocked copy and upload it again.',
        422
      );
    }
    throw new ResumeAuditError(
      'This PDF appears to be corrupted or unreadable. Please re-export it as a standard PDF.',
      422
    );
  }
}

function cleanStr(value: unknown, fallback = 'Not Mentioned'): string {
  const s = typeof value === 'string' ? value.trim() : '';
  return s || fallback;
}

function cleanArr(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter((item) => item.length > 0);
}

const EXTRACTION_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    fullName: { type: Type.STRING },
    email: { type: Type.STRING },
    phoneNumber: { type: Type.STRING },
    location: { type: Type.STRING },
    linkedinProfile: { type: Type.STRING },
    portfolioUrl: { type: Type.STRING },
    professionalHeadline: { type: Type.STRING },
    professionalSummary: { type: Type.STRING },
    totalExperience: { type: Type.STRING },
    inferredExperienceLevel: { type: Type.STRING },
    inferredProfession: { type: Type.STRING },
    employmentHistory: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          role: { type: Type.STRING },
          company: { type: Type.STRING },
          duration: { type: Type.STRING },
          location: { type: Type.STRING },
          highlights: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['role', 'company', 'duration', 'location', 'highlights'],
      },
    },
    previousCompanies: { type: Type.ARRAY, items: { type: Type.STRING } },
    jobTitles: { type: Type.ARRAY, items: { type: Type.STRING } },
    responsibilities: { type: Type.ARRAY, items: { type: Type.STRING } },
    projects: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          role: { type: Type.STRING },
          duration: { type: Type.STRING },
          summary: { type: Type.STRING },
          outcomes: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['title', 'role', 'duration', 'summary', 'outcomes'],
      },
    },
    skills: { type: Type.ARRAY, items: { type: Type.STRING } },
    toolsAndTechnologies: { type: Type.ARRAY, items: { type: Type.STRING } },
    educationalQualifications: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          degree: { type: Type.STRING },
          institution: { type: Type.STRING },
          year: { type: Type.STRING },
          details: { type: Type.STRING },
        },
        required: ['degree', 'institution', 'year', 'details'],
      },
    },
    certifications: { type: Type.ARRAY, items: { type: Type.STRING } },
    achievements: { type: Type.ARRAY, items: { type: Type.STRING } },
    measurableResults: { type: Type.ARRAY, items: { type: Type.STRING } },
    extractionNotes: {
      type: Type.OBJECT,
      properties: {
        isScannedPdf: { type: Type.BOOLEAN },
        detectedLanguage: { type: Type.STRING },
        extractionConfidence: { type: Type.STRING },
        limitations: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: [
        'isScannedPdf',
        'detectedLanguage',
        'extractionConfidence',
        'limitations',
      ],
    },
  },
  required: [
    'fullName',
    'email',
    'phoneNumber',
    'location',
    'linkedinProfile',
    'portfolioUrl',
    'professionalHeadline',
    'professionalSummary',
    'totalExperience',
    'inferredExperienceLevel',
    'inferredProfession',
    'employmentHistory',
    'previousCompanies',
    'jobTitles',
    'responsibilities',
    'projects',
    'skills',
    'toolsAndTechnologies',
    'educationalQualifications',
    'certifications',
    'achievements',
    'measurableResults',
    'extractionNotes',
  ],
};

export async function extractResumeWithGemini(params: {
  pdfBase64: string;
  fileName: string;
  targets?: Partial<AuditUserTargets>;
}): Promise<{
  pageCount: number;
  byteLength: number;
  extractedProfile: ExtractedResumeProfile;
}> {
  const { cleanBase64, byteLength, pageCount } = await validateAndInspectPdfBase64(
    params.pdfBase64
  );

  const ai = getGeminiClient();
  const prompt = [
    `Extract structured candidate resume data from the attached PDF ("${params.fileName}", ${pageCount} page(s)).`,
    `Read every page carefully, including multi-column sidebars, headers, footers, tables, and embedded text inside scanned images (perform full OCR if pages are image-based).`,
    ``,
    `STRICT RULES:`,
    `1. NEVER invent, guess, or fabricate missing information. If a field is missing from the resume, output "Not Mentioned" for string fields or [] for arrays.`,
    `2. Extract verbatim or faithfully summarized responsibilities, projects, tools, certifications, achievements, and any measurable numerical/percentage results stated in the resume.`,
    `3. NEVER infer or record protected characteristics (age, gender, religion, caste, race, ethnicity, marital status, disability) even if a photo or personal hint appears.`,
    `4. In extractionNotes.isScannedPdf, report true if pages appear scanned/image-based without selectable text. Note any unreadable sections, non-English text, or missing contact details in extractionNotes.limitations.`,
    params.targets?.portfolioUrl
      ? `5. Note: The user also supplied portfolio URL "${params.targets.portfolioUrl}" as optional input; include it in portfolioUrl only if the resume lacks one or note it faithfully.`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const response = await generateWithModelFallback((modelId) =>
    ai.models.generateContent({
      model: modelId,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: 'application/pdf',
              data: cleanBase64,
            },
          },
          { text: prompt },
        ],
      },
      config: {
        systemInstruction:
          'You are a precision resume parser with OCR support for UXD Vault. Extract only verifiable facts present in the uploaded PDF resume. Never fabricate missing facts or protected demographic traits.',
        responseMimeType: 'application/json',
        responseSchema: EXTRACTION_RESPONSE_SCHEMA,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    })
  );

  const parsed = parseGeminiJsonResponse(
    response.text ?? '',
    'Unable to extract content from this PDF. Please verify the file is readable and try again.',
    'Resume extraction returned an unexpected format. Please retry.'
  );

  const notesRaw = (parsed.extractionNotes ?? {}) as Record<string, unknown>;
  const confidenceRaw = cleanStr(notesRaw.extractionConfidence, 'Moderate');
  const extractionConfidence: 'High' | 'Moderate' | 'Partial' =
    confidenceRaw === 'High' || confidenceRaw === 'Partial'
      ? confidenceRaw
      : 'Moderate';

  const extractedProfile: ExtractedResumeProfile = {
    fullName: cleanStr(parsed.fullName, 'Candidate Name Not Mentioned'),
    email: cleanStr(parsed.email),
    phoneNumber: cleanStr(parsed.phoneNumber),
    location: cleanStr(parsed.location),
    linkedinProfile: cleanStr(parsed.linkedinProfile),
    portfolioUrl: cleanStr(
      parsed.portfolioUrl && parsed.portfolioUrl !== 'Not Mentioned'
        ? parsed.portfolioUrl
        : params.targets?.portfolioUrl || 'Not Mentioned'
    ),
    professionalHeadline: cleanStr(parsed.professionalHeadline),
    professionalSummary: cleanStr(parsed.professionalSummary),
    totalExperience: cleanStr(parsed.totalExperience, 'Insufficient Evidence'),
    inferredExperienceLevel: cleanStr(parsed.inferredExperienceLevel, 'Entry-level'),
    inferredProfession: cleanStr(parsed.inferredProfession, 'Product / UX Design'),
    employmentHistory: Array.isArray(parsed.employmentHistory)
      ? parsed.employmentHistory.map((item) => {
          const e = (item ?? {}) as Record<string, unknown>;
          return {
            role: cleanStr(e.role),
            company: cleanStr(e.company),
            duration: cleanStr(e.duration),
            location: cleanStr(e.location),
            highlights: cleanArr(e.highlights),
          };
        })
      : [],
    previousCompanies: cleanArr(parsed.previousCompanies),
    jobTitles: cleanArr(parsed.jobTitles),
    responsibilities: cleanArr(parsed.responsibilities),
    projects: Array.isArray(parsed.projects)
      ? parsed.projects.map((item) => {
          const p = (item ?? {}) as Record<string, unknown>;
          return {
            title: cleanStr(p.title),
            role: cleanStr(p.role),
            duration: cleanStr(p.duration),
            summary: cleanStr(p.summary),
            outcomes: cleanArr(p.outcomes),
          };
        })
      : [],
    skills: cleanArr(parsed.skills),
    toolsAndTechnologies: cleanArr(parsed.toolsAndTechnologies),
    educationalQualifications: Array.isArray(parsed.educationalQualifications)
      ? parsed.educationalQualifications.map((item) => {
          const ed = (item ?? {}) as Record<string, unknown>;
          return {
            degree: cleanStr(ed.degree),
            institution: cleanStr(ed.institution),
            year: cleanStr(ed.year),
            details: cleanStr(ed.details, ''),
          };
        })
      : [],
    certifications: cleanArr(parsed.certifications),
    achievements: cleanArr(parsed.achievements),
    measurableResults: cleanArr(parsed.measurableResults),
    extractionNotes: {
      isScannedPdf: Boolean(notesRaw.isScannedPdf),
      detectedLanguage: cleanStr(notesRaw.detectedLanguage, 'English'),
      extractionConfidence,
      limitations: cleanArr(notesRaw.limitations),
    },
  };

  return {
    pageCount,
    byteLength,
    extractedProfile,
  };
}

const REPORT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    resolvedTargetRole: { type: Type.STRING },
    isTargetRoleAiInferred: { type: Type.BOOLEAN },
    dimensions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          key: { type: Type.STRING },
          label: { type: Type.STRING },
          score: { type: Type.INTEGER },
          maxScore: { type: Type.INTEGER },
          summaryLine: { type: Type.STRING },
          explanation: { type: Type.STRING },
          supportingEvidence: { type: Type.ARRAY, items: { type: Type.STRING } },
          identifiedWeaknesses: { type: Type.ARRAY, items: { type: Type.STRING } },
          recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'key',
          'label',
          'score',
          'maxScore',
          'summaryLine',
          'explanation',
          'supportingEvidence',
          'identifiedWeaknesses',
          'recommendations',
        ],
      },
    },
    page1Overview: {
      type: Type.OBJECT,
      properties: {
        topStrengths: { type: Type.ARRAY, items: { type: Type.STRING } },
        topAreasToImprove: { type: Type.ARRAY, items: { type: Type.STRING } },
        keyTakeaway: { type: Type.STRING },
      },
      required: ['topStrengths', 'topAreasToImprove', 'keyTakeaway'],
    },
    page2RecruiterView: {
      type: Type.OBJECT,
      properties: {
        whatIsClear: { type: Type.ARRAY, items: { type: Type.STRING } },
        needsExplanation: { type: Type.ARRAY, items: { type: Type.STRING } },
        whatIsMissing: { type: Type.ARRAY, items: { type: Type.STRING } },
        firstImpression: {
          type: Type.OBJECT,
          properties: {
            profile: { type: Type.STRING },
            strength: { type: Type.STRING },
            mainQuestion: { type: Type.STRING },
          },
          required: ['profile', 'strength', 'mainQuestion'],
        },
        recruiterPerspective: { type: Type.STRING },
      },
      required: [
        'whatIsClear',
        'needsExplanation',
        'whatIsMissing',
        'firstImpression',
        'recruiterPerspective',
      ],
    },
    page3Positioning: {
      type: Type.OBJECT,
      properties: {
        currentPositioning: { type: Type.STRING },
        recommendedPositioning: { type: Type.STRING },
        recommendedRoleBanner: { type: Type.STRING },
        bannerHighlightSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
        positioningGap: { type: Type.STRING },
        skillCategories: {
          type: Type.OBJECT,
          properties: {
            coreSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
            tools: { type: Type.ARRAY, items: { type: Type.STRING } },
            softSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
            industryKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['coreSkills', 'tools', 'softSkills', 'industryKeywords'],
        },
        recommendedHeadlines: { type: Type.ARRAY, items: { type: Type.STRING } },
        positioningImprovementAdvice: { type: Type.STRING },
      },
      required: [
        'currentPositioning',
        'recommendedPositioning',
        'recommendedRoleBanner',
        'bannerHighlightSkills',
        'positioningGap',
        'skillCategories',
        'recommendedHeadlines',
        'positioningImprovementAdvice',
      ],
    },
    page4ExperienceImpact: {
      type: Type.OBJECT,
      properties: {
        experienceTable: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              roleCompany: { type: Type.STRING },
              responsibility: { type: Type.STRING },
              ownership: { type: Type.STRING },
              scale: { type: Type.STRING },
              result: { type: Type.STRING },
              metric: { type: Type.STRING },
              evidenceNote: { type: Type.STRING },
            },
            required: [
              'roleCompany',
              'responsibility',
              'ownership',
              'scale',
              'result',
              'metric',
              'evidenceNote',
            ],
          },
        },
        whatExperienceShows: { type: Type.ARRAY, items: { type: Type.STRING } },
        whatIsNotClear: { type: Type.ARRAY, items: { type: Type.STRING } },
        impactCheck: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              area: { type: Type.STRING },
              status: { type: Type.STRING },
              indicator: { type: Type.STRING },
              detail: { type: Type.STRING },
            },
            required: ['area', 'status', 'indicator', 'detail'],
          },
        },
      },
      required: [
        'experienceTable',
        'whatExperienceShows',
        'whatIsNotClear',
        'impactCheck',
      ],
    },
    page5BulletAudit: {
      type: Type.OBJECT,
      properties: {
        examples: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              currentBullet: { type: Type.STRING },
              problem: { type: Type.STRING },
              betterVersion: { type: Type.STRING },
              whyItIsBetter: { type: Type.STRING },
            },
            required: ['currentBullet', 'problem', 'betterVersion', 'whyItIsBetter'],
          },
        },
        insufficientBulletsNote: { type: Type.STRING },
      },
      required: ['examples', 'insufficientBulletsNote'],
    },
    page6ResultsBehindWork: {
      type: Type.OBJECT,
      properties: {
        uxResults: { type: Type.ARRAY, items: { type: Type.STRING } },
        productResults: { type: Type.ARRAY, items: { type: Type.STRING } },
        businessResults: { type: Type.ARRAY, items: { type: Type.STRING } },
        scaleIndicators: { type: Type.ARRAY, items: { type: Type.STRING } },
        whereToFindInfo: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              source: { type: Type.STRING },
              guidance: { type: Type.STRING },
            },
            required: ['source', 'guidance'],
          },
        },
        reminderNote: { type: Type.STRING },
      },
      required: [
        'uxResults',
        'productResults',
        'businessResults',
        'scaleIndicators',
        'whereToFindInfo',
        'reminderNote',
      ],
    },
    page7AtsKeywords: {
      type: Type.OBJECT,
      properties: {
        checks: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              criterion: { type: Type.STRING },
              status: { type: Type.STRING },
              detail: { type: Type.STRING },
            },
            required: ['criterion', 'status', 'detail'],
          },
        },
        missingKeywordsCritical: { type: Type.ARRAY, items: { type: Type.STRING } },
        mustHaveKeywords: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              keyword: { type: Type.STRING },
              status: { type: Type.STRING },
            },
            required: ['keyword', 'status'],
          },
        },
        foundKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
        integrationRuleAndExample: { type: Type.STRING },
      },
      required: [
        'checks',
        'missingKeywordsCritical',
        'mustHaveKeywords',
        'foundKeywords',
        'integrationRuleAndExample',
      ],
    },
    page8WritingQuality: {
      type: Type.OBJECT,
      properties: {
        checks: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              dimension: { type: Type.STRING },
              status: { type: Type.STRING },
              detail: { type: Type.STRING },
            },
            required: ['dimension', 'status', 'detail'],
          },
        },
        spellingAudit: {
          type: Type.OBJECT,
          properties: {
            statusLabel: { type: Type.STRING },
            cleanLexiconPass: { type: Type.BOOLEAN },
            lexiconSummary: { type: Type.STRING },
            taxonomySummary: { type: Type.STRING },
            typoRiskText: { type: Type.STRING },
            defectsFound: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  original: { type: Type.STRING },
                  correction: { type: Type.STRING },
                  context: { type: Type.STRING },
                },
                required: ['original', 'correction', 'context'],
              },
            },
          },
          required: [
            'statusLabel',
            'cleanLexiconPass',
            'lexiconSummary',
            'taxonomySummary',
            'typoRiskText',
            'defectsFound',
          ],
        },
        actionVerbUpgrades: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              weakVerb: { type: Type.STRING },
              strongerAlternatives: { type: Type.STRING },
            },
            required: ['weakVerb', 'strongerAlternatives'],
          },
        },
        beforeAfterExamples: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              before: { type: Type.STRING },
              after: { type: Type.STRING },
            },
            required: ['before', 'after'],
          },
        },
        writingRule: { type: Type.STRING },
      },
      required: [
        'checks',
        'spellingAudit',
        'actionVerbUpgrades',
        'beforeAfterExamples',
        'writingRule',
      ],
    },
    page9CareerMap: {
      type: Type.OBJECT,
      properties: {
        disclaimer: { type: Type.STRING },
        candidateSkillset: {
          type: Type.OBJECT,
          properties: {
            primarySkillsLabel: { type: Type.STRING },
            primarySkills: { type: Type.ARRAY, items: { type: Type.STRING } },
            domainToolsLabel: { type: Type.STRING },
            domainTools: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: [
            'primarySkillsLabel',
            'primarySkills',
            'domainToolsLabel',
            'domainTools',
          ],
        },
        companyTiers: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              tier: { type: Type.STRING },
              companyType: { type: Type.STRING },
              fitLevel: { type: Type.STRING },
              mainRequirement: { type: Type.STRING },
              reason: { type: Type.STRING },
            },
            required: ['tier', 'companyType', 'fitLevel', 'mainRequirement', 'reason'],
          },
        },
        targetRoles: {
          type: Type.OBJECT,
          properties: {
            priorityTargets: { type: Type.ARRAY, items: { type: Type.STRING } },
            stretchTargets: { type: Type.ARRAY, items: { type: Type.STRING } },
            experimentalTargets: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['priorityTargets', 'stretchTargets', 'experimentalTargets'],
        },
      },
      required: ['disclaimer', 'candidateSkillset', 'companyTiers', 'targetRoles'],
    },
    page10MarketReadiness: {
      type: Type.OBJECT,
      properties: {
        subtitle: { type: Type.STRING },
        readinessTable: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              area: { type: Type.STRING },
              companiesLookFor: { type: Type.STRING },
              currentProfile: { type: Type.STRING },
              gapStatus: { type: Type.STRING },
            },
            required: ['area', 'companiesLookFor', 'currentProfile', 'gapStatus'],
          },
        },
        readyNow: { type: Type.ARRAY, items: { type: Type.STRING } },
        needsMoreWork: { type: Type.ARRAY, items: { type: Type.STRING } },
        mostSuitableRoles: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: [
        'subtitle',
        'readinessTable',
        'readyNow',
        'needsMoreWork',
        'mostSuitableRoles',
      ],
    },
    page11ActionPlan: {
      type: Type.OBJECT,
      properties: {
        stages: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              stageNumber: { type: Type.INTEGER },
              title: { type: Type.STRING },
              actionText: { type: Type.STRING },
              bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['stageNumber', 'title', 'actionText', 'bullets'],
          },
        },
        top5Actions: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              rank: { type: Type.INTEGER },
              title: { type: Type.STRING },
              actionDetail: { type: Type.STRING },
            },
            required: ['rank', 'title', 'actionDetail'],
          },
        },
        finalTakeaway: { type: Type.STRING },
      },
      required: ['stages', 'top5Actions', 'finalTakeaway'],
    },
  },
  required: [
    'resolvedTargetRole',
    'isTargetRoleAiInferred',
    'dimensions',
    'page1Overview',
    'page2RecruiterView',
    'page3Positioning',
    'page4ExperienceImpact',
    'page5BulletAudit',
    'page6ResultsBehindWork',
    'page7AtsKeywords',
    'page8WritingQuality',
    'page9CareerMap',
    'page10MarketReadiness',
    'page11ActionPlan',
  ],
};

function sanitizeStrength(val: unknown): 'STRONG' | 'MODERATE' | 'LIMITED' | 'WEAK' {
  const s = String(val ?? '').toUpperCase().trim();
  if (s === 'STRONG' || s === 'MODERATE' || s === 'LIMITED' || s === 'WEAK') return s;
  return 'MODERATE';
}

function sanitizeDiagnostic(val: unknown): 'GOOD' | 'NEEDS WORK' | 'GAP' {
  const s = String(val ?? '').toUpperCase().trim();
  if (s === 'GOOD' || s === 'NEEDS WORK' || s === 'GAP') return s;
  return 'NEEDS WORK';
}

function sanitizeFitLevel(val: unknown): 'VERY STRONG' | 'STRONG' | 'MODERATE' | 'STRETCH' {
  const s = String(val ?? '').toUpperCase().trim();
  if (s === 'VERY STRONG' || s === 'STRONG' || s === 'MODERATE' || s === 'STRETCH') {
    return s;
  }
  return 'MODERATE';
}

function sanitizeGapStatus(val: unknown): 'Ready' | 'Minor' | 'Gap' {
  const s = String(val ?? '').trim();
  if (s === 'Ready' || s === 'Minor' || s === 'Gap') return s;
  if (/ready/i.test(s)) return 'Ready';
  if (/gap/i.test(s)) return 'Gap';
  return 'Minor';
}

function sanitizeMetricPresence(
  val: unknown
): 'Found in Resume' | 'Qualitatively Described' | 'Not Mentioned' {
  const s = String(val ?? '').trim();
  if (s === 'Found in Resume' || s === 'Qualitatively Described' || s === 'Not Mentioned') {
    return s;
  }
  if (/found/i.test(s)) return 'Found in Resume';
  if (/qualit/i.test(s)) return 'Qualitatively Described';
  return 'Not Mentioned';
}

export async function generateResumeAuditWithGemini(params: {
  extractedProfile: ExtractedResumeProfile;
  targets: AuditUserTargets;
  thresholds?: Partial<ReadinessThresholds>;
  pdfBase64?: string;
}): Promise<{
  resolvedTargetRole: string;
  isTargetRoleAiInferred: boolean;
  thresholds: ReadinessThresholds;
  dimensions: DimensionScoreItem[];
  overallScore: number;
  readinessTier: ReadinessTier;
  report: AuditReportContent;
}> {
  const thresholds = normalizeThresholds(params.thresholds);
  const ai = getGeminiClient();

  const hasExplicitRole = Boolean(params.targets.targetRole?.trim());
  const targetExpLabel =
    params.targets.targetExperienceLevel === 'auto'
      ? `Auto-detected (${params.extractedProfile.inferredExperienceLevel})`
      : params.targets.targetExperienceLevel;

  const prompt = [
    `Generate a complete, deeply personalized 11-page UXD Vault Resume Audit & Career Intelligence report based strictly on the verified candidate profile below (and attached PDF if present).`,
    ``,
    `CANDIDATE PROFILE (Confirmed by User):`,
    JSON.stringify(params.extractedProfile, null, 2),
    ``,
    `TARGET CONFIGURATION:`,
    `- Target Job Role: ${hasExplicitRole ? params.targets.targetRole.trim() : 'Not provided — infer the single most fitting role from actual resume evidence and set isTargetRoleAiInferred = true'}`,
    `- Target Industry: ${params.targets.targetIndustry?.trim() || 'Infer from resume background or keep general'}`,
    `- Target Experience Level: ${targetExpLabel}`,
    `- Target Country / Market: ${params.targets.targetCountry?.trim() || 'Global / Remote-friendly'}`,
    `- Portfolio URL: ${params.targets.portfolioUrl?.trim() || params.extractedProfile.portfolioUrl}`,
    ``,
    `SCORING RUBRIC (STRICT 100-POINT MODEL — RETURN ALL 7 KEYS EXACTLY):`,
    ...SCORING_DIMENSION_RUBRIC.map(
      (d) => `- key="${d.key}", label="${d.label}", maxScore=${d.maxScore} (${d.description})`
    ),
    ``,
    `ADAPTIVE CONSULTANCY RULES (CRITICAL):`,
    `1. Be an honest, evidence-driven resume consultant—NEVER generic or templated. Cite actual projects, companies, tools, and exact bullet text from the resume.`,
    `2. Adapt evaluation criteria to the candidate's actual background and experience level:`,
    `   - Students / Freshers / Interns must NOT be penalized for lacking full-time roles; evaluate academic projects, internships, freelance work, craft depth, and initiative.`,
    `   - Senior / Experienced professionals must be evaluated on end-to-end ownership, cross-functional leadership, complexity, scale, and business outcomes.`,
    `   - Graphic Designers, Engineers, PMs, or non-UX roles must receive role-authentic criteria (e.g., adapt "UX/Product Evidence" and Page 6/Page 10 indicators to their true profession while keeping the 7 rubric keys and maxScores exact).`,
    `3. NEVER fabricate experience, achievements, companies, skills, certifications, or numbers. Where metrics are missing, mark them "Not Mentioned" and use explicit placeholders like "[X%]" or "[N users]" in Bullet Quality Audit rewrites.`,
    `4. The score evaluates resume quality, evidence, and professional presentation—never claim it measures human ability or guarantees employment.`,
    `5. NEVER use or mention protected characteristics (age, gender, religion, caste, race, disability).`,
    `6. Page requirements:`,
    `   - Page 1: 3-5 topStrengths, 3-5 topAreasToImprove, personalized keyTakeaway.`,
    `   - Page 2: Recruiter first-scan breakdown (whatIsClear, needsExplanation, whatIsMissing, firstImpression, recruiterPerspective).`,
    `   - Page 3: Professional positioning (current vs recommended, positioningGap, 4 skill categories, 2 recommendedHeadlines based ONLY on actual experience, positioningImprovementAdvice).`,
    `   - Page 4: Experience & Impact table covering ALL roles/key projects (STRONG/MODERATE/LIMITED/WEAK ratings + evidenceNote), whatExperienceShows, whatIsNotClear, and 4-row impactCheck (UX Impact, Product Impact, Business Impact, Scale & Reach marked Found in Resume / Qualitatively Described / Not Mentioned).`,
    `   - Page 5: Bullet Quality Audit with at least 3 actual weak/improvable bullets from the resume (or explain in insufficientBulletsNote if fewer than 3 exist), rewriting each with Action + Context + Responsibility + Outcome.`,
    `   - Page 6: Find the Results Behind Your Work (4 metric groups adapted to candidate's profession + whereToFindInfo + NEVER MAKE UP A NUMBER reminder).`,
    `   - Page 7: ATS & Keyword Readiness (7 criteria rows, missingKeywordsCritical, 8-12 mustHaveKeywords marked Found/Missing, foundKeywords, integrationRuleAndExample). Never suggest claiming unverified skills.`,
    `   - Page 8: Writing & Content Quality (7 checks: Grammar & Spelling, Sentence Length, Action Verbs, Specificity, Professional Tone, Readability, Consistency; real spellingAudit defects if any exist in the text; actionVerbUpgrades; beforeAfterExamples from actual resume lines; writingRule).`,
    `   - Page 9: Career Opportunity Map (disclaimer, candidateSkillset, 4 companyTiers [Tier 1, Tier 2, Tier 3, S Tier] with fitLevel and reason, priority/stretch/experimental target roles).`,
    `   - Page 10: Market & Role Readiness (5-6 area comparison rows, readyNow, needsMoreWork, 3-5 mostSuitableRoles).`,
    `   - Page 11: Action Plan (4 stages titled strictly "POSITIONING", "EXPERIENCE", "RESULTS", "FINAL REVIEW", ranked Top 5 Actions 1..5, and concise finalTakeaway).`,
  ].join('\n');

  const parts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [];

  if (params.pdfBase64) {
    try {
      const { cleanBase64 } = await validateAndInspectPdfBase64(params.pdfBase64);
      parts.push({
        inlineData: {
          mimeType: 'application/pdf',
          data: cleanBase64,
        },
      });
    } catch {
      // Proceed using confirmed extractedProfile if PDF binary was omitted or unavailable
    }
  }
  parts.push({ text: prompt });

  const response = await generateWithModelFallback((modelId) =>
    ai.models.generateContent({
      model: modelId,
      contents: { parts },
      config: {
        systemInstruction:
          'You are the Senior Career & Resume Strategy Consultant powering UXD Vault. Produce rigorous, non-generic, strictly evidence-grounded 11-page resume audits. Never hallucinate metrics, credentials, or employers.',
        responseMimeType: 'application/json',
        responseSchema: REPORT_RESPONSE_SCHEMA,
        thinkingConfig: {
          thinkingLevel:
            modelId === PRIMARY_MODEL_ID ? ThinkingLevel.MEDIUM : ThinkingLevel.LOW,
        },
      },
    })
  );

  const raw = parseGeminiJsonResponse(
    response.text ?? '',
    'AI analysis returned an empty response. Please try again.',
    'Failed to parse generated audit report. Please retry.'
  );

  // Normalize & mathematically enforce all 7 weighted scoring dimensions
  const rawDims = Array.isArray(raw.dimensions) ? raw.dimensions : [];
  const dimByKey = new Map<ScoringDimensionKey, Record<string, unknown>>();
  for (const item of rawDims) {
    if (item && typeof item === 'object' && 'key' in item) {
      const k = String((item as Record<string, unknown>).key) as ScoringDimensionKey;
      dimByKey.set(k, item as Record<string, unknown>);
    }
  }

  const dimensions: DimensionScoreItem[] = SCORING_DIMENSION_RUBRIC.map((def) => {
    const match = dimByKey.get(def.key) ?? {};
    const rawScore = Number(match.score ?? 0);
    const clampedScore = Number.isFinite(rawScore)
      ? Math.max(0, Math.min(def.maxScore, Math.round(rawScore)))
      : 0;

    return {
      key: def.key,
      label: def.label,
      score: clampedScore,
      maxScore: def.maxScore,
      summaryLine: cleanStr(match.summaryLine, def.description),
      explanation: cleanStr(match.explanation, def.description),
      supportingEvidence: cleanArr(match.supportingEvidence),
      identifiedWeaknesses: cleanArr(match.identifiedWeaknesses),
      recommendations: cleanArr(match.recommendations),
    };
  });

  const overallScore = computeOverallScore(dimensions);
  const readinessTier = classifyReadinessTier(overallScore, thresholds);

  const resolvedTargetRole = hasExplicitRole
    ? params.targets.targetRole.trim()
    : cleanStr(
        raw.resolvedTargetRole,
        params.extractedProfile.inferredProfession || 'Product / UX Designer'
      );
  const isTargetRoleAiInferred = !hasExplicitRole;

  const p1 = (raw.page1Overview ?? {}) as Record<string, unknown>;
  const p2 = (raw.page2RecruiterView ?? {}) as Record<string, unknown>;
  const p2First = (p2.firstImpression ?? {}) as Record<string, unknown>;
  const p3 = (raw.page3Positioning ?? {}) as Record<string, unknown>;
  const p3Skills = (p3.skillCategories ?? {}) as Record<string, unknown>;
  const p4 = (raw.page4ExperienceImpact ?? {}) as Record<string, unknown>;
  const p5 = (raw.page5BulletAudit ?? {}) as Record<string, unknown>;
  const p6 = (raw.page6ResultsBehindWork ?? {}) as Record<string, unknown>;
  const p7 = (raw.page7AtsKeywords ?? {}) as Record<string, unknown>;
  const p8 = (raw.page8WritingQuality ?? {}) as Record<string, unknown>;
  const p8Spell = (p8.spellingAudit ?? {}) as Record<string, unknown>;
  const p9 = (raw.page9CareerMap ?? {}) as Record<string, unknown>;
  const p9Skillset = (p9.candidateSkillset ?? {}) as Record<string, unknown>;
  const p9Targets = (p9.targetRoles ?? {}) as Record<string, unknown>;
  const p10 = (raw.page10MarketReadiness ?? {}) as Record<string, unknown>;
  const p11 = (raw.page11ActionPlan ?? {}) as Record<string, unknown>;

  const report: AuditReportContent = {
    page1Overview: {
      topStrengths: cleanArr(p1.topStrengths).slice(0, 5),
      topAreasToImprove: cleanArr(p1.topAreasToImprove).slice(0, 5),
      keyTakeaway: cleanStr(p1.keyTakeaway, 'Insufficient Evidence'),
    },
    page2RecruiterView: {
      whatIsClear: cleanArr(p2.whatIsClear),
      needsExplanation: cleanArr(p2.needsExplanation),
      whatIsMissing: cleanArr(p2.whatIsMissing),
      firstImpression: {
        profile: cleanStr(p2First.profile, resolvedTargetRole),
        strength: cleanStr(p2First.strength, 'Not Mentioned'),
        mainQuestion: cleanStr(p2First.mainQuestion, 'Insufficient Evidence'),
      },
      recruiterPerspective: cleanStr(p2.recruiterPerspective, 'Insufficient Evidence'),
    },
    page3Positioning: {
      currentPositioning: cleanStr(p3.currentPositioning, 'Insufficient Evidence'),
      recommendedPositioning: cleanStr(p3.recommendedPositioning, resolvedTargetRole),
      recommendedRoleBanner: cleanStr(p3.recommendedRoleBanner, resolvedTargetRole).toUpperCase(),
      bannerHighlightSkills: cleanArr(p3.bannerHighlightSkills).slice(0, 6),
      positioningGap: cleanStr(p3.positioningGap, 'Insufficient Evidence'),
      skillCategories: {
        coreSkills: cleanArr(p3Skills.coreSkills),
        tools: cleanArr(p3Skills.tools),
        softSkills: cleanArr(p3Skills.softSkills),
        industryKeywords: cleanArr(p3Skills.industryKeywords),
      },
      recommendedHeadlines: cleanArr(p3.recommendedHeadlines).slice(0, 2),
      positioningImprovementAdvice: cleanStr(
        p3.positioningImprovementAdvice,
        'Align your headline and summary directly with verified work outputs and target role expectations.'
      ),
    },
    page4ExperienceImpact: {
      experienceTable: Array.isArray(p4.experienceTable)
        ? p4.experienceTable.map((row) => {
            const r = (row ?? {}) as Record<string, unknown>;
            return {
              roleCompany: cleanStr(r.roleCompany, 'Experience Entry'),
              responsibility: sanitizeStrength(r.responsibility),
              ownership: sanitizeStrength(r.ownership),
              scale: sanitizeStrength(r.scale),
              result: sanitizeStrength(r.result),
              metric: sanitizeStrength(r.metric),
              evidenceNote: cleanStr(r.evidenceNote, ''),
            };
          })
        : [],
      whatExperienceShows: cleanArr(p4.whatExperienceShows),
      whatIsNotClear: cleanArr(p4.whatIsNotClear),
      impactCheck: (['UX Impact', 'Product Impact', 'Business Impact', 'Scale & Reach'] as const).map(
        (areaName, idx) => {
          const rawRows = Array.isArray(p4.impactCheck) ? p4.impactCheck : [];
          const found =
            rawRows.find(
              (item) =>
                item &&
                typeof item === 'object' &&
                String((item as Record<string, unknown>).area ?? '').toLowerCase() ===
                  areaName.toLowerCase()
            ) ?? rawRows[idx];
          const r = (found ?? {}) as Record<string, unknown>;
          return {
            area: areaName,
            status: sanitizeMetricPresence(r.status),
            indicator: cleanStr(r.indicator, 'Not Mentioned'),
            detail: cleanStr(r.detail, ''),
          };
        }
      ),
    },
    page5BulletAudit: {
      examples: Array.isArray(p5.examples)
        ? p5.examples.slice(0, 4).map((ex) => {
            const b = (ex ?? {}) as Record<string, unknown>;
            return {
              currentBullet: cleanStr(b.currentBullet, 'Insufficient source bullet in resume.'),
              problem: cleanStr(b.problem, 'Lacks clear outcome or measurable scope.'),
              betterVersion: cleanStr(b.betterVersion, 'Action + Context + Responsibility + [Outcome]'),
              whyItIsBetter: cleanStr(b.whyItIsBetter, 'Adds structured ownership and outcome clarity.'),
            };
          })
        : [],
      insufficientBulletsNote: cleanStr(p5.insufficientBulletsNote, ''),
    },
    page6ResultsBehindWork: {
      uxResults: cleanArr(p6.uxResults),
      productResults: cleanArr(p6.productResults),
      businessResults: cleanArr(p6.businessResults),
      scaleIndicators: cleanArr(p6.scaleIndicators),
      whereToFindInfo: Array.isArray(p6.whereToFindInfo)
        ? p6.whereToFindInfo.map((w) => {
            const item = (w ?? {}) as Record<string, unknown>;
            return {
              source: cleanStr(item.source, 'Project Documentation'),
              guidance: cleanStr(item.guidance, 'Review project notes for measurable outcomes.'),
            };
          })
        : [],
      reminderNote: cleanStr(
        p6.reminderNote,
        'Use only numbers that can be verified and explained. If an exact number is not available, describe the qualitative result or scale instead.'
      ),
    },
    page7AtsKeywords: {
      checks: Array.isArray(p7.checks)
        ? p7.checks.map((c) => {
            const item = (c ?? {}) as Record<string, unknown>;
            return {
              criterion: cleanStr(item.criterion, 'RESUME STRUCTURE'),
              status: sanitizeDiagnostic(item.status),
              detail: cleanStr(item.detail, ''),
            };
          })
        : [],
      missingKeywordsCritical: cleanArr(p7.missingKeywordsCritical),
      mustHaveKeywords: Array.isArray(p7.mustHaveKeywords)
        ? p7.mustHaveKeywords.map((kw) => {
            const item = (kw ?? {}) as Record<string, unknown>;
            const statusStr = String(item.status ?? '').toLowerCase() === 'found' ? 'Found' : 'Missing';
            return {
              keyword: cleanStr(item.keyword, 'Role Keyword'),
              status: statusStr,
            };
          })
        : [],
      foundKeywords: cleanArr(p7.foundKeywords),
      integrationRuleAndExample: cleanStr(
        p7.integrationRuleAndExample,
        'Place missing and must-have keywords naturally inside experience achievement bullets tied to real work—never claim unsupported skills.'
      ),
    },
    page8WritingQuality: {
      checks: Array.isArray(p8.checks)
        ? p8.checks.map((c) => {
            const item = (c ?? {}) as Record<string, unknown>;
            return {
              dimension: cleanStr(item.dimension, 'Grammar & Spelling'),
              status: sanitizeDiagnostic(item.status),
              detail: cleanStr(item.detail, ''),
            };
          })
        : [],
      spellingAudit: {
        statusLabel: cleanStr(p8Spell.statusLabel, 'STATUS: CHECK COMPLETE'),
        cleanLexiconPass: Boolean(p8Spell.cleanLexiconPass),
        lexiconSummary: cleanStr(p8Spell.lexiconSummary, 'English Lexicon Checked'),
        taxonomySummary: cleanStr(p8Spell.taxonomySummary, 'Role Taxonomy Checked'),
        typoRiskText: cleanStr(p8Spell.typoRiskText, 'Low typo screening risk'),
        defectsFound: Array.isArray(p8Spell.defectsFound)
          ? p8Spell.defectsFound.map((d) => {
              const item = (d ?? {}) as Record<string, unknown>;
              return {
                original: cleanStr(item.original, ''),
                correction: cleanStr(item.correction, ''),
                context: cleanStr(item.context, ''),
              };
            })
          : [],
      },
      actionVerbUpgrades: Array.isArray(p8.actionVerbUpgrades)
        ? p8.actionVerbUpgrades.map((v) => {
            const item = (v ?? {}) as Record<string, unknown>;
            return {
              weakVerb: cleanStr(item.weakVerb, 'Worked on'),
              strongerAlternatives: cleanStr(item.strongerAlternatives, 'Spearheaded, Architected, Delivered'),
            };
          })
        : [],
      beforeAfterExamples: Array.isArray(p8.beforeAfterExamples)
        ? p8.beforeAfterExamples.map((ex) => {
            const item = (ex ?? {}) as Record<string, unknown>;
            return {
              before: cleanStr(item.before, ''),
              after: cleanStr(item.after, ''),
            };
          })
        : [],
      writingRule: cleanStr(
        p8.writingRule,
        'Explain what you did, why you did it, and what changed because of your work.'
      ),
    },
    page9CareerMap: {
      disclaimer: cleanStr(
        p9.disclaimer,
        'This is a career-fit guide based on the skills and experience shown in the resume. It is not a hiring guarantee.'
      ),
      candidateSkillset: {
        primarySkillsLabel: cleanStr(p9Skillset.primarySkillsLabel, 'CORE SKILLS'),
        primarySkills: cleanArr(p9Skillset.primarySkills),
        domainToolsLabel: cleanStr(p9Skillset.domainToolsLabel, 'DOMAIN & TOOLS'),
        domainTools: cleanArr(p9Skillset.domainTools),
      },
      companyTiers: Array.isArray(p9.companyTiers)
        ? p9.companyTiers.map((t) => {
            const item = (t ?? {}) as Record<string, unknown>;
            return {
              tier: cleanStr(item.tier, 'Tier 2'),
              companyType: cleanStr(item.companyType, 'Product Companies'),
              fitLevel: sanitizeFitLevel(item.fitLevel),
              mainRequirement: cleanStr(item.mainRequirement, ''),
              reason: cleanStr(item.reason, ''),
            };
          })
        : [],
      targetRoles: {
        priorityTargets: cleanArr(p9Targets.priorityTargets),
        stretchTargets: cleanArr(p9Targets.stretchTargets),
        experimentalTargets: cleanArr(p9Targets.experimentalTargets),
      },
    },
    page10MarketReadiness: {
      subtitle: cleanStr(
        p10.subtitle,
        `How well the current profile matches common ${resolvedTargetRole} expectations.`
      ),
      readinessTable: Array.isArray(p10.readinessTable)
        ? p10.readinessTable.map((row) => {
            const item = (row ?? {}) as Record<string, unknown>;
            return {
              area: cleanStr(item.area, 'Core Craft'),
              companiesLookFor: cleanStr(item.companiesLookFor, 'Industry Standard'),
              currentProfile: cleanStr(item.currentProfile, 'MODERATE'),
              gapStatus: sanitizeGapStatus(item.gapStatus),
            };
          })
        : [],
      readyNow: cleanArr(p10.readyNow),
      needsMoreWork: cleanArr(p10.needsMoreWork),
      mostSuitableRoles: cleanArr(p10.mostSuitableRoles).slice(0, 5),
    },
    page11ActionPlan: {
      stages: (['POSITIONING', 'EXPERIENCE', 'RESULTS', 'FINAL REVIEW'] as const).map(
        (stageTitle, idx) => {
          const rawStages = Array.isArray(p11.stages) ? p11.stages : [];
          const found =
            rawStages.find(
              (s) =>
                s &&
                typeof s === 'object' &&
                String((s as Record<string, unknown>).title ?? '')
                  .toUpperCase()
                  .includes(stageTitle)
            ) ?? rawStages[idx];
          const item = (found ?? {}) as Record<string, unknown>;
          return {
            stageNumber: idx + 1,
            title: stageTitle,
            actionText: cleanStr(item.actionText, 'Refine resume clarity and verified evidence.'),
            bullets: cleanArr(item.bullets),
          };
        }
      ),
      top5Actions: Array.isArray(p11.top5Actions)
        ? p11.top5Actions.slice(0, 5).map((act, idx) => {
            const item = (act ?? {}) as Record<string, unknown>;
            return {
              rank: idx + 1,
              title: cleanStr(item.title, `Priority Action ${idx + 1}`),
              actionDetail: cleanStr(item.actionDetail, ''),
            };
          })
        : [],
      finalTakeaway: cleanStr(p11.finalTakeaway, 'Focus on quantifying real outcomes behind your strongest work.'),
    },
  };

  return {
    resolvedTargetRole,
    isTargetRoleAiInferred,
    thresholds,
    dimensions,
    overallScore,
    readinessTier,
    report,
  };
}
