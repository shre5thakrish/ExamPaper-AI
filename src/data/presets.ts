import type { ExamPaperData, FormatPreset } from '../types/exam';

export const FORMAT_PRESETS: FormatPreset[] = [
  {
    id: 'school-term',
    name: 'School Term Exam',
    shortLabel: 'School Term',
    description: 'Group A (Objective), Group B (Short), Group C (Long) with right-aligned marks.',
    structureHint: 'Centered school header, general instructions, and Groups A/B/C.',
    defaultHeader: {
      schoolName: 'Sunrise Secondary School',
      address: 'Kathmandu, Nepal',
      examName: 'First Terminal Examination — 2083',
      subject: 'Science & Technology',
      classGrade: 'Grade 9',
      timeAllowed: '2 hrs 15 mins',
      fullMarks: '75',
      passMarks: '30',
    },
  },
  {
    id: 'mcq-objective',
    name: 'Multiple Choice / Objective Test',
    shortLabel: 'MCQ / Objective',
    description: 'Numbered MCQ items with (a)–(d) options, fill-in-the-blanks, and true/false.',
    structureHint: 'Two-column choice grid, single-best-answer instructions, quick scoring.',
    defaultHeader: {
      schoolName: 'Horizon Model Academy',
      address: 'Lalitpur, Nepal',
      examName: 'Monthly Objective Assessment',
      subject: 'General Science & Mathematics',
      classGrade: 'Grade 10',
      timeAllowed: '45 mins',
      fullMarks: '25',
      passMarks: '10',
    },
  },
  {
    id: 'college-exam',
    name: 'College Mid-Term / Final',
    shortLabel: 'College Exam',
    description: 'Formal Sections A, B, and C for university or +2 semester examinations.',
    structureHint: 'Course code header, formal attempt rules, structured long-answer rubrics.',
    defaultHeader: {
      schoolName: 'Everest College of Science & Management',
      address: 'Pokhara, Nepal',
      examName: 'Semester Mid-Term Examination',
      subject: 'Physics (PHY-201)',
      classGrade: 'B.Sc. Second Year',
      timeAllowed: '3 hrs',
      fullMarks: '80',
      passMarks: '32',
    },
  },
];

export const SAMPLE_QUESTION_TEXT = `Sunrise Secondary School
First Terminal Examination 2083
Class: 9 | Subject: Science | Time: 2 hrs 15 mins | FM: 75 | PM: 30

Group A: Objective Questions (10 marks)
1. Tick the correct answer: (4x1=4)
   i) SI unit of force is: (a) Joule (b) Newton (c) Watt (d) Pascal
   ii) Chemical formula of Sulphuric acid is: (a) HCl (b) HNO3 (c) H2SO4 (d) NaOH
   iii) Which organelle is called the powerhouse of the cell? (a) Ribosome (b) Nucleus (c) Mitochondria (d) Golgi body
   iv) Acceleration due to gravity on Earth is approximately: (a) 8.9 m/s2 (b) 9.8 m/s2 (c) 10.8 m/s2 (d) 6.5 m/s2

2. Fill in the blanks: (3x1=3)
   a) The rate of change of velocity is called __________.
   b) Atomic number of Carbon is __________.
   c) SI unit of pressure is __________.

3. Match the following: (3x1=3)
   Column A: Ohm's Law | Photosynthesis | Density
   Column B: Mass / Volume | V = I × R | Chlorophyll

Group B: Short Answer Questions (Attempt all) (20 marks)
4. State Newton's Second Law of Motion and derive F = m × a. (4)
5. Differentiate between speed and velocity (any two points). (3)
6. Write the balanced chemical equation for: (a) Hydrogen + Oxygen -> Water (b) Calcium carbonate on heating. (4)
7. Define work and power. Calculate the work done when a force of 50 N moves an object through 12 m. (4)
8. Label the main parts of a plant cell (briefly explain cell wall and chloroplast). (5)

Group C: Long Answer / Devanagari Section (Optional Sample)
9. Solve: A body of mass 5 kg starts from rest and reaches a velocity of 20 m/s in 4 seconds. Find acceleration and applied force. (6)
OR
   Define energy conservation law and explain kinetic vs potential energy with formulas. (6)
10. नेपाली खण्ड: बल (Force) भनेको के हो? यसको SI एकाइ लेखी दुई ओटा असरहरू उल्लेख गर्नुहोस्। (4)`;

export const SAMPLE_EXAM_PAPER: ExamPaperData = {
  header: {
    schoolName: 'Sunrise Secondary School',
    address: 'Kathmandu, Nepal',
    examName: 'First Terminal Examination — 2083',
    subject: 'Science & Technology',
    classGrade: 'Grade 9',
    timeAllowed: '2 hrs 15 mins',
    fullMarks: '75',
    passMarks: '30',
  },
  generalInstructions: [
    'Candidates are required to give their answers in their own words as far as practicable.',
    'The figures in the margin indicate full marks. Attempt all questions neatly.',
  ],
  sections: [
    {
      title: 'Group A: Objective Questions',
      instruction: 'Choose the best option or complete each statement accurately.',
      marksLabel: '[10 × 1 = 10]',
      items: [
        {
          number: '1.',
          text: 'The SI unit of force is:',
          marks: '[1]',
          options: ['(a) Joule', '(b) Newton', '(c) Watt', '(d) Pascal'],
        },
        {
          number: '2.',
          text: 'Which of the following is the chemical formula of Sulphuric acid?',
          marks: '[1]',
          options: ['(a) HCl', '(b) HNO₃', '(c) H₂SO₄', '(d) NaOH'],
        },
        {
          number: '3.',
          text: 'Which organelle is known as the powerhouse of the cell?',
          marks: '[1]',
          options: [
            '(a) Ribosome',
            '(b) Nucleus',
            '(c) Mitochondria',
            '(d) Golgi apparatus',
          ],
        },
        {
          number: '4.',
          text: 'Acceleration due to gravity on Earth is approximately:',
          marks: '[1]',
          options: ['(a) 8.9 m/s²', '(b) 9.8 m/s²', '(c) 10.8 m/s²', '(d) 6.5 m/s²'],
        },
        {
          number: '5.',
          text: 'Fill in the blanks:',
          marks: '[3 × 1 = 3]',
          subQuestions: [
            {
              label: 'a)',
              text: 'The rate of change of velocity is called __________.',
            },
            {
              label: 'b)',
              text: 'The atomic number of Carbon is __________.',
            },
            {
              label: 'c)',
              text: 'A push or pull acting on a body is known as force.',
            },
          ],
        },
        {
          number: '6.',
          text: 'Match the following columns correctly:',
          marks: '[3 × 1 = 3]',
          table: {
            headers: ['Column A', 'Column B'],
            rows: [
              ['a) Ohm’s Law', 'i) Mass / Volume'],
              ['b) Photosynthesis', 'ii) V = I × R'],
              ['c) Density', 'iii) Chlorophyll'],
            ],
          },
        },
      ],
    },
    {
      title: 'Group B: Short Answer Questions',
      instruction: 'Attempt all questions. Show steps clearly for numerical problems.',
      marksLabel: '[15]',
      items: [
        {
          number: '7.',
          text: 'State Newton’s Second Law of Motion and derive the relation F = m × a.',
          marks: '[4]',
        },
        {
          number: '8.',
          text: 'Differentiate between speed and velocity (any two points).',
          marks: '[3]',
        },
        {
          number: '9.',
          text: 'Write balanced chemical equations for the following reactions:',
          marks: '[2 + 2 = 4]',
          subQuestions: [
            { label: 'a)', text: 'Hydrogen + Oxygen → Water' },
            { label: 'b)', text: 'Thermal decomposition of Calcium carbonate (CaCO₃)' },
          ],
        },
        {
          number: '10.',
          text: 'Define work and power. Calculate the work done when a force of 50 N displaces an object by 12 m in the direction of force.',
          marks: '[4]',
        },
      ],
    },
    {
      title: 'Group C: Long Answer & Bilingual Question',
      instruction: 'Attempt the following questions in detail.',
      marksLabel: '[10]',
      items: [
        {
          number: '11.',
          text: 'A body of mass 5 kg starts from rest and attains a velocity of 20 m/s in 4 seconds. Calculate:',
          marks: '[3 + 3 = 6]',
          subQuestions: [
            { label: 'i)', text: 'The uniform acceleration produced.' },
            { label: 'ii)', text: 'The net external force applied on the body.' },
          ],
        },
        {
          text: 'OR',
          isNote: true,
        },
        {
          number: '11.',
          text: 'State the law of conservation of energy. Explain kinetic energy and potential energy with their mathematical formulas and one example each.',
          marks: '[6]',
        },
        {
          number: '12.',
          text: 'नेपाली खण्ड: बल (Force) भनेको के हो? यसको SI एकाइ लेखी दुई ओटा मुख्य असरहरू उल्लेख गर्नुहोस्।',
          marks: '[4]',
        },
      ],
    },
  ],
  footerNote: '— End of Question Paper —',
};
