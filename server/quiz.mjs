import { randomUUID } from 'node:crypto';
import { subjects } from '../src/data.ts';
import { detectLlmConfig } from './planner.mjs';
import { requireThat } from './validation.mjs';

const QUESTION_BANK = {
  [subjects[0]]: [
    {
      topic: 'Graph algorithms',
      question: 'Which traversal algorithm always discovers the shortest path (minimum edge count) in an unweighted graph?',
      options: ['Breadth-First Search (BFS)', 'Depth-First Search (DFS)', 'Kruskal’s algorithm', 'Topological sort'],
      correctIndex: 0,
      explanation: 'BFS explores nodes layer by layer by distance from the source, guaranteeing minimum hops in unweighted graphs.'
    },
    {
      topic: 'Binary trees',
      question: 'Which traversal of a Binary Search Tree yields keys in strictly non-decreasing sorted order?',
      options: ['Pre-order traversal', 'In-order traversal', 'Post-order traversal', 'Level-order traversal'],
      correctIndex: 1,
      explanation: 'In-order traversal visits Left subtree, Root, then Right subtree, producing sorted output for a valid BST.'
    },
    {
      topic: 'Hashing',
      question: 'What is the expected lookup time complexity in a hash table with separate chaining and load factor O(1)?',
      options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
      correctIndex: 0,
      explanation: 'When buckets stay bounded by a constant average load factor under uniform hashing, lookup runs in O(1) expected time.'
    },
    {
      topic: 'Time complexity',
      question: 'What is the worst-case time complexity of building a binary heap from n unsorted elements using bottom-up heapify?',
      options: ['O(n log n)', 'O(n)', 'O(log n)', 'O(n^2)'],
      correctIndex: 1,
      explanation: 'Most nodes are near the leaves with small sift-down distances; summing work across all levels converges to O(n).'
    }
  ],
  [subjects[1]]: [
    {
      topic: 'Normalization & 3NF',
      question: 'A relation in 2NF is guaranteed to be in 3NF if it contains no:',
      options: ['Foreign keys', 'Transitive dependencies of non-prime attributes on a candidate key', 'Composite primary keys', 'Multi-valued NULL columns'],
      correctIndex: 1,
      explanation: '3NF eliminates transitive functional dependencies (X -> Y -> Z) where Y is not a superkey and Z is non-prime.'
    },
    {
      topic: 'SQL joins',
      question: 'Which SQL join returns all rows from the left table even when there is no matching row in the right table?',
      options: ['INNER JOIN', 'LEFT OUTER JOIN', 'CROSS JOIN', 'NATURAL INNER JOIN'],
      correctIndex: 1,
      explanation: 'LEFT OUTER JOIN preserves unmatched rows from the left relation and fills right columns with NULL.'
    },
    {
      topic: 'Transactions & ACID',
      question: 'Which ACID property ensures that committed database changes survive a sudden power failure or crash?',
      options: ['Atomicity', 'Consistency', 'Isolation', 'Durability'],
      correctIndex: 3,
      explanation: 'Durability guarantees via write-ahead logs (WAL) that once a transaction commits, its effects persist.'
    },
    {
      topic: 'Indexing',
      question: 'Why are B+ trees preferred over B-trees for disk-based database indexes?',
      options: [
        'B+ trees store all data pointers only in leaf nodes, maximizing fanout and linked range scans',
        'B+ trees do not require balanced height',
        'B+ trees never split nodes on insertion',
        'B+ trees have O(1) worst-case lookup without hashing'
      ],
      correctIndex: 0,
      explanation: 'Internal nodes hold only routing keys, giving higher branching factor and sequential leaf scans.'
    }
  ],
  [subjects[2]]: [
    {
      topic: 'Bayes’ theorem',
      question: 'In Bayes’ theorem P(A|B) = P(B|A)P(A) / P(B), what does P(A) represent?',
      options: ['Posterior probability', 'Likelihood', 'Prior probability of event A', 'Marginal evidence'],
      correctIndex: 2,
      explanation: 'P(A) is the initial prior belief in A before observing evidence B.'
    },
    {
      topic: 'Random variables',
      question: 'For two independent random variables X and Y, which identity always holds for variance?',
      options: ['Var(X - Y) = Var(X) - Var(Y)', 'Var(X + Y) = Var(X) + Var(Y)', 'Var(2X) = 2Var(X)', 'Var(X + c) = Var(X) + c'],
      correctIndex: 1,
      explanation: 'Because Cov(X, Y) = 0 for independent variables, Var(X ± Y) = Var(X) + Var(Y).'
    },
    {
      topic: 'Hypothesis testing',
      question: 'A p-value smaller than the chosen significance level alpha leads you to:',
      options: ['Accept the null hypothesis with 100% certainty', 'Reject the null hypothesis', 'Increase Type II error probability', 'Discard the sample data'],
      correctIndex: 1,
      explanation: 'When p < alpha, the observed statistic is sufficiently unlikely under H0 to reject H0.'
    },
    {
      topic: 'Distributions',
      question: 'Which distribution models the number of independent events occurring in a fixed interval at constant average rate?',
      options: ['Uniform distribution', 'Poisson distribution', 'Chi-square distribution', 'Student t-distribution'],
      correctIndex: 1,
      explanation: 'The Poisson distribution counts rare/independent arrivals in a fixed window with parameter lambda.'
    }
  ],
  [subjects[3]]: [
    {
      topic: 'CPU scheduling',
      question: 'Which scheduling algorithm gives the minimum average waiting time for a fixed set of ready processes?',
      options: ['First-Come First-Served', 'Shortest Job First (SJF)', 'Round Robin', 'Priority without preemption'],
      correctIndex: 1,
      explanation: 'SJF provably minimizes average waiting time by executing shorter bursts first.'
    },
    {
      topic: 'Deadlocks',
      question: 'Which of the following is NOT one of Coffman’s four necessary conditions for deadlock?',
      options: ['Mutual exclusion', 'Hold and wait', 'Preemption allowed', 'Circular wait'],
      correctIndex: 2,
      explanation: 'Deadlock requires NO preemption; allowing preemption breaks deadlock.'
    },
    {
      topic: 'Virtual memory',
      question: 'What triggers a page fault in a virtual memory operating system?',
      options: [
        'CPU cache hit in L1',
        'Accessing a valid page whose present bit in the page table is 0 (not in RAM)',
        'Context switching between two threads of the same process',
        'Executing a system call in kernel mode'
      ],
      correctIndex: 1,
      explanation: 'When the page resides on backing store rather than a physical frame, the MMU traps to the OS page-fault handler.'
    },
    {
      topic: 'Synchronization',
      question: 'A binary semaphore initialized to 1 behaves closest to a:',
      options: ['Mutex lock for mutual exclusion', 'Paging table', 'FIFO pipe', 'Clock interrupt handler'],
      correctIndex: 0,
      explanation: 'A binary semaphore initialized to 1 permits at most one thread into the critical section at a time.'
    }
  ],
  [subjects[4]]: [
    {
      topic: 'IP addressing',
      question: 'How many usable host addresses are available in a /26 IPv4 subnet?',
      options: ['64', '62', '30', '126'],
      correctIndex: 1,
      explanation: 'A /26 leaves 6 host bits (2^6 = 64 addresses); subtracting network and broadcast addresses yields 62.'
    },
    {
      topic: 'Transport layer',
      question: 'How does TCP ensure reliable, ordered delivery over unreliable IP packets?',
      options: [
        'Sequence numbers, acknowledgments (ACKs), and retransmission timers',
        'Broadcasting every packet on all interfaces',
        'Removing checksums for faster forwarding',
        'Using ARP instead of DNS'
      ],
      correctIndex: 0,
      explanation: 'TCP detects loss and reordering using byte-stream sequence numbers, cumulative/SACK ACKs, and RTO timers.'
    },
    {
      topic: 'Routing',
      question: 'Which algorithm does OSPF use internally to compute shortest paths from its link-state database?',
      options: ['Bellman-Ford distance vector', 'Dijkstra’s shortest-path first', 'Token bucket', 'CSMA/CD'],
      correctIndex: 1,
      explanation: 'Link-state routing protocols like OSPF run Dijkstra’s SPF algorithm on the full topology graph.'
    },
    {
      topic: 'Application layer',
      question: 'Which protocol translates human-readable domain names into IP addresses?',
      options: ['DHCP', 'ICMP', 'DNS', 'SMTP'],
      correctIndex: 2,
      explanation: 'The Domain Name System (DNS) resolves hostnames to A/AAAA IP records.'
    }
  ]
};

function sanitizeQuestions(rawList) {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .map(item => {
      if (!item || typeof item !== 'object') return null;
      const question = typeof item.question === 'string' ? item.question.trim().slice(0, 280) : '';
      const options = Array.isArray(item.options)
        ? item.options.filter(o => typeof o === 'string' && o.trim()).map(o => o.trim().slice(0, 180)).slice(0, 4)
        : [];
      const correctIndex = Number(item.correctIndex);
      const explanation = typeof item.explanation === 'string' && item.explanation.trim()
        ? item.explanation.trim().slice(0, 280)
        : 'Review the core concept and trace a concrete example.';
      const topic = typeof item.topic === 'string' && item.topic.trim() ? item.topic.trim().slice(0, 80) : 'Core Concept';
      if (!question || options.length !== 4 || !Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) {
        return null;
      }
      return { topic, question, options, correctIndex, explanation };
    })
    .filter(Boolean)
    .slice(0, 5);
}

async function generateViaLlm(config, subject, topic, fetchImpl) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  const prompt = [
    `Generate 4 concise university-level multiple-choice questions for Computer Science students.`,
    `Subject: ${subject}`,
    `Target weak topic: ${topic || 'Core syllabus concepts'}`,
    `Return ONLY valid JSON: {"questions":[{"topic":"${topic || subject}","question":"...","options":["A","B","C","D"],"correctIndex":0,"explanation":"1 sentence"}]}`
  ].join('\n');

  try {
    let text = '';
    if (config.provider === 'gemini') {
      const url = `${config.baseUrl}/models/${encodeURIComponent(config.model)}:generateContent?key=${encodeURIComponent(config.apiKey)}`;
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.4 }
        }),
        signal: controller.signal
      });
      if (!res.ok) throw new Error(`Gemini returned ${res.status}`);
      const data = await res.json();
      text = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    } else {
      const url = `${config.baseUrl.replace(/\/$/, '')}/chat/completions`;
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
        body: JSON.stringify({
          model: config.model,
          temperature: 0.4,
          response_format: { type: 'json_object' },
          messages: [{ role: 'user', content: prompt }]
        }),
        signal: controller.signal
      });
      if (!res.ok) throw new Error(`OpenAI returned ${res.status}`);
      const data = await res.json();
      text = data?.choices?.[0]?.message?.content ?? '';
    }
    const parsed = JSON.parse(text);
    const cleaned = sanitizeQuestions(parsed?.questions);
    if (cleaned.length < 3) throw new Error('Insufficient valid questions from LLM.');
    return cleaned;
  } finally {
    clearTimeout(timeout);
  }
}

export async function createQuiz(db, { fetchImpl = fetch, env = process.env } = {}) {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS quiz_attempts(
      id TEXT PRIMARY KEY,
      student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      subject TEXT NOT NULL,
      topic TEXT NOT NULL,
      score INTEGER NOT NULL,
      total INTEGER NOT NULL,
      created_at BIGINT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_quiz_attempts_student ON quiz_attempts(student_id);
  `);

  async function getMastery(user) {
    const rows = await db.all(
      `SELECT subject, topic, score, total, created_at
       FROM quiz_attempts
       WHERE student_id = ?
       ORDER BY created_at DESC
       LIMIT 50`,
      user.id
    );

    const bySubject = {};
    for (const row of rows) {
      const score = Number(row.score);
      const total = Number(row.total);
      if (!bySubject[row.subject]) bySubject[row.subject] = { earned: 0, total: 0, attempts: 0, weakTopics: [] };
      bySubject[row.subject].earned += score;
      bySubject[row.subject].total += total;
      bySubject[row.subject].attempts += 1;
      if (total > 0 && score / total < 0.75 && !bySubject[row.subject].weakTopics.includes(row.topic)) {
        bySubject[row.subject].weakTopics.push(row.topic);
      }
    }

    return {
      recentAttempts: rows.map(r => {
        const score = Number(r.score);
        const total = Number(r.total);
        return {
          subject: r.subject,
          topic: r.topic,
          score,
          total,
          percent: total ? Math.round((score / total) * 100) : 0,
          createdAt: Number(r.created_at)
        };
      }),
      bySubject: Object.fromEntries(
        Object.entries(bySubject).map(([subj, stat]) => [
          subj,
          {
            masteryPercent: stat.total ? Math.round((stat.earned / stat.total) * 100) : 0,
            attempts: stat.attempts,
            weakTopics: stat.weakTopics
          }
        ])
      )
    };
  }

  async function generateQuiz(_user, body) {
    const subject = typeof body?.subject === 'string' && body.subject.trim() ? body.subject.trim().slice(0, 80) : subjects[0];
    const topic = typeof body?.topic === 'string' ? body.topic.trim().slice(0, 80) : '';
    const llm = detectLlmConfig(env);

    // Fetch approved/available study materials for this subject so custom subjects can be grounded
    let materialSnippets = [];
    try {
      const matRows = await db.all(
        `SELECT title, description, mime_type, content FROM study_materials WHERE subject = ? ORDER BY created_at DESC LIMIT 3`,
        subject
      );
      materialSnippets = matRows
        .filter(m => String(m.mime_type || '').startsWith('text/'))
        .map(m => ({
          title: m.title,
          text: `${m.description}\n${Buffer.from(m.content).toString('utf8')}`.trim().slice(0, 1500)
        }))
        .filter(m => m.text.length > 20);
    } catch {
      materialSnippets = [];
    }

    if (llm.configured) {
      try {
        const contextTopic = materialSnippets.length
          ? `${topic || subject} (Grounded in course notes: ${materialSnippets.map(m => `${m.title}: ${m.text.slice(0, 400)}`).join(' | ')})`
          : topic;
        const questions = await generateViaLlm(llm, subject, contextTopic, fetchImpl);
        return {
          available: true,
          subject,
          topic: topic || 'Comprehensive Review',
          engine: llm.provider,
          model: llm.model,
          questions
        };
      } catch {
        // Fall through to curated bank or material-grounded questions below
      }
    }

    const bank = QUESTION_BANK[subject];
    if (bank && bank.length > 0) {
      const prioritized = topic
        ? [
            ...bank.filter(q => q.topic.toLowerCase().includes(topic.toLowerCase())),
            ...bank.filter(q => !q.topic.toLowerCase().includes(topic.toLowerCase()))
          ]
        : bank;

      return {
        available: true,
        subject,
        topic: topic || 'Comprehensive Review',
        engine: 'curated-bank',
        model: 'cs-curriculum-v1',
        questions: prioritized.slice(0, 4)
      };
    }

    // For custom subjects without curated bank: generate honest material-based recall cards if text notes exist
    if (materialSnippets.length > 0) {
      const lines = materialSnippets[0].text
        .split(/\r?\n|[.!?]+/)
        .map(l => l.trim())
        .filter(l => l.length >= 25 && l.length <= 180)
        .slice(0, 4);
      if (lines.length >= 2) {
        const materialQuestions = lines.map((fact, idx) => ({
          topic: topic || materialSnippets[0].title,
          question: `Based on "${materialSnippets[0].title}", which statement is accurate?`,
          options: [
            fact,
            'This topic is excluded from the current syllabus and requires no review.',
            'None of the lecture notes apply to practical problem solving.',
            'Both A and B are false according to the uploaded notes.'
          ],
          correctIndex: 0,
          explanation: `From teacher material "${materialSnippets[0].title}": ${fact}`
        }));
        return {
          available: true,
          subject,
          topic: topic || materialSnippets[0].title,
          engine: 'course-materials',
          model: 'notes-synthesis-v1',
          questions: materialQuestions
        };
      }
    }

    // Honest unavailability instead of returning unrelated Data Structures questions
    return {
      available: false,
      subject,
      topic: topic || 'Core Review',
      engine: 'unavailable',
      model: 'none',
      reason: `Question set unavailable for "${subject}" yet. Ask your teacher to upload text notes in Study Materials or configure an AI key.`,
      questions: []
    };
  }

  async function submitAttempt(user, body) {
    const subject = typeof body?.subject === 'string' ? body.subject.trim() : '';
    const topic = typeof body?.topic === 'string' && body.topic.trim() ? body.topic.trim().slice(0, 80) : 'Core Concept';
    const score = Number(body?.score);
    const total = Number(body?.total);

    requireThat(subject.length >= 2 && subject.length <= 80, 'Valid subject is required.');
    requireThat(Number.isInteger(total) && total >= 1 && total <= 20, 'Invalid question count.');
    requireThat(Number.isInteger(score) && score >= 0 && score <= total, 'Invalid quiz score.');

    const now = Date.now();
    await db.transaction(async () => {
      await db.run(
        'INSERT INTO quiz_attempts VALUES(?,?,?,?,?,?,?)',
        randomUUID(),
        user.id,
        subject,
        topic,
        score,
        total,
        now
      );
      await db.run("UPDATE meta SET value = value + 1 WHERE key = 'revision'");
    });

    return {
      ok: true,
      percent: Math.round((score / total) * 100),
      mastery: await getMastery(user)
    };
  }

  return {
    getMastery,
    generateQuiz,
    submitAttempt
  };
}
