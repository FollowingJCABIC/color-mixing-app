import React, { useMemo, useState } from 'react';
import ReactDOM from 'react-dom/client';
import './styles.css';
import './paint-quiz.css';

const MAX_SELECTION = 4;
const QUIZ_SIZE = 8;

const PIGMENTS = [
  { id: 'red', name: 'Cadmium Red', hex: '#d33f31' },
  { id: 'yellow', name: 'Cadmium Yellow', hex: '#f4bf2a' },
  { id: 'blue', name: 'Ultramarine Blue', hex: '#3257b7' },
  { id: 'white', name: 'Titanium White', hex: '#f1efe8' },
  { id: 'black', name: 'Ivory Black', hex: '#191a1f' },
];

const PIGMENT_BY_ID = Object.fromEntries(PIGMENTS.map((pigment) => [pigment.id, pigment]));

const QUESTION_BANK = [
  {
    id: 'orange',
    target: 'Vivid Orange',
    targetHex: '#d87a2c',
    prompt: 'Paint a bright orange marigold petal.',
    accepted: [['red', 'yellow']],
    explanation: 'In subtractive paint mixing, orange comes from red + yellow.',
  },
  {
    id: 'spring-green',
    target: 'Spring Green',
    targetHex: '#5d9443',
    prompt: 'Mix a fresh green for new leaves.',
    accepted: [['yellow', 'blue']],
    explanation: 'Yellow + blue is the base route to green in pigment mixing.',
  },
  {
    id: 'violet',
    target: 'Royal Violet',
    targetHex: '#68489f',
    prompt: 'Mix a rich violet for flower shadows.',
    accepted: [['red', 'blue']],
    explanation: 'Red + blue creates violet in subtractive/painting workflows.',
  },
  {
    id: 'mint',
    target: 'Mint Tint',
    targetHex: '#a3c7b0',
    prompt: 'Create a light mint wall color.',
    accepted: [['yellow', 'blue', 'white']],
    explanation: 'Start with green (yellow + blue) and add white to create a tint.',
  },
  {
    id: 'peach',
    target: 'Pastel Peach',
    targetHex: '#e8b29f',
    prompt: 'Mix a soft peach skin-tone highlight.',
    accepted: [['red', 'yellow', 'white']],
    explanation: 'Warm orange base (red + yellow) plus white gives peach.',
  },
  {
    id: 'olive',
    target: 'Olive Green',
    targetHex: '#717137',
    prompt: 'Mix an olive uniform color.',
    accepted: [
      ['yellow', 'blue', 'black'],
      ['yellow', 'blue', 'red'],
    ],
    explanation: 'Olive is a muted green: start from yellow + blue, then neutralize with black or red.',
  },
  {
    id: 'brown',
    target: 'Earth Brown',
    targetHex: '#7b5a3d',
    prompt: 'Mix a natural soil brown.',
    accepted: [['red', 'yellow', 'blue']],
    explanation: 'Combining all three primaries pushes the mixture toward brown/neutral earth tones.',
  },
  {
    id: 'lavender',
    target: 'Dusty Lavender',
    targetHex: '#b5a1c8',
    prompt: 'Create a pale lavender accent.',
    accepted: [['red', 'blue', 'white']],
    explanation: 'Make violet first (red + blue), then add white to lighten it.',
  },
  {
    id: 'navy',
    target: 'Charcoal Navy',
    targetHex: '#2f3958',
    prompt: 'Darken blue for a near-navy shadow.',
    accepted: [['blue', 'black']],
    explanation: 'Adding black to blue deepens value while keeping blue dominant.',
  },
  {
    id: 'warm-gray',
    target: 'Warm Gray',
    targetHex: '#9a8f83',
    prompt: 'Mix a warm neutral for background walls.',
    accepted: [['red', 'yellow', 'blue', 'white']],
    explanation: 'A neutral mix of all primaries, then white, yields a warm gray tint.',
  },
];

const shuffle = (items) => {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
};

const makeQuiz = () => shuffle(QUESTION_BANK).slice(0, Math.min(QUIZ_SIZE, QUESTION_BANK.length));

const recipeKey = (recipe) => [...recipe].sort().join('|');
const recipeLabel = (recipe) => recipe.map((id) => PIGMENT_BY_ID[id]?.name ?? id).join(' + ');

const scoreMessage = (ratio) => {
  if (ratio >= 0.9) return 'Excellent painterly intuition.';
  if (ratio >= 0.7) return 'Strong subtractive mixing instincts.';
  if (ratio >= 0.5) return 'Solid start. Keep practicing neutrals and tints.';
  return 'Good baseline. Focus on how white/black and complements mute color.';
};

function PaintQuiz() {
  const [questions, setQuestions] = useState(makeQuiz);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState([]);
  const [results, setResults] = useState([]);
  const [feedback, setFeedback] = useState(null);
  const [selectionError, setSelectionError] = useState('');

  const finished = index >= questions.length;
  const question = questions[index];
  const score = results.filter((result) => result.correct).length;
  const ratio = questions.length ? score / questions.length : 0;

  const selectedNames = useMemo(
    () => selected.map((id) => PIGMENT_BY_ID[id]?.name ?? id).join(' + '),
    [selected]
  );

  const togglePigment = (pigmentId) => {
    if (feedback) return;
    setSelectionError('');

    if (!selected.includes(pigmentId) && selected.length >= MAX_SELECTION) {
      setSelectionError(`Choose up to ${MAX_SELECTION} pigments.`);
      return;
    }

    setSelected((prev) => {
      if (prev.includes(pigmentId)) {
        return prev.filter((id) => id !== pigmentId);
      }
      return [...prev, pigmentId];
    });
  };

  const submitAnswer = () => {
    if (!question || feedback) return;
    if (!selected.length) {
      setSelectionError('Choose at least one pigment before checking.');
      return;
    }

    const chosenKey = recipeKey(selected);
    const acceptedKeys = question.accepted.map(recipeKey);
    const correct = acceptedKeys.includes(chosenKey);

    setResults((prev) => [
      ...prev,
      {
        questionId: question.id,
        target: question.target,
        selected: [...selected],
        accepted: question.accepted,
        correct,
      },
    ]);
    setFeedback({
      correct,
      explanation: question.explanation,
    });
  };

  const nextQuestion = () => {
    if (!feedback) return;
    setSelected([]);
    setFeedback(null);
    setSelectionError('');
    setIndex((prev) => prev + 1);
  };

  const restartQuiz = () => {
    setQuestions(makeQuiz());
    setIndex(0);
    setSelected([]);
    setResults([]);
    setFeedback(null);
    setSelectionError('');
  };

  return (
    <div className="app paint-quiz">
      <header className="hero">
        <h1>Subtractive Paint Quiz</h1>
        <p>
          Train real painting instincts. For each target color, choose pigments you would physically
          mix in a subtractive model.
        </p>
        <div className="chips">
          <span className="chip">Pigment workflow</span>
          <span className="chip">Tints and shades</span>
          <span className="chip">RYB intuition</span>
        </div>
        <div className="hero-actions">
          <a className="secondary" href="/">Back to Color Studio</a>
          <a className="secondary" href="/subtractive-math.html">Open Subtractive Math</a>
          <a className="secondary" href="/sound-lab.html">Open Sound Lab</a>
        </div>
      </header>

      {finished ? (
        <section className="panel quiz-panel" style={{ '--accent': 'var(--accent-sub)' }}>
          <div className="panel-header">
            <div>
              <h2>Quiz Results</h2>
              <p>
                Score: {score}/{questions.length}
              </p>
            </div>
            <span className="panel-tag">{Math.round(ratio * 100)}%</span>
          </div>

          <p className="quiz-summary">{scoreMessage(ratio)}</p>

          <div className="quiz-results">
            {results.map((result, i) => (
              <article key={`${result.questionId}-${i}`} className="quiz-result-row">
                <div>
                  <strong>{result.target}</strong>
                  <div className="mix-note">
                    Your mix: {result.selected.length ? recipeLabel(result.selected) : 'None selected'}
                  </div>
                  <div className="mix-note">Best answer: {result.accepted.map(recipeLabel).join(' or ')}</div>
                </div>
                <span className={`status-pill ${result.correct ? 'pass' : 'fail'}`}>
                  {result.correct ? 'Correct' : 'Review'}
                </span>
              </article>
            ))}
          </div>

          <div className="quiz-actions">
            <button className="primary" type="button" onClick={restartQuiz}>
              New Quiz
            </button>
          </div>
        </section>
      ) : (
        <section className="panel quiz-panel" style={{ '--accent': 'var(--accent-sub)' }}>
          <div className="panel-header">
            <div>
              <h2>
                Question {index + 1} of {questions.length}
              </h2>
              <p>{question.prompt}</p>
            </div>
            <span className="panel-tag">subtractive</span>
          </div>

          <div className="target-card">
            <div className="target-swatch" style={{ background: question.targetHex }} />
            <div>
              <div className="target-label">Target color</div>
              <strong>{question.target}</strong>
              <div className="mix-note">{question.targetHex.toUpperCase()}</div>
            </div>
          </div>

          <div className="pigment-grid">
            {PIGMENTS.map((pigment) => {
              const active = selected.includes(pigment.id);
              return (
                <button
                  key={pigment.id}
                  type="button"
                  className={`pigment-chip${active ? ' active' : ''}`}
                  onClick={() => togglePigment(pigment.id)}
                >
                  <span className="pigment-dot" style={{ background: pigment.hex }} />
                  {pigment.name}
                </button>
              );
            })}
          </div>

          <div className="selected-readout">
            <span>Selected mix:</span>
            <code>{selectedNames || 'No pigments selected'}</code>
          </div>

          {selectionError && <p className="quiz-error">{selectionError}</p>}

          {feedback && (
            <div className={`quiz-feedback ${feedback.correct ? 'pass' : 'fail'}`}>
              <strong>{feedback.correct ? 'Correct' : 'Not quite'}.</strong> {feedback.explanation}
              {!feedback.correct && (
                <div className="mix-note">Best answer: {question.accepted.map(recipeLabel).join(' or ')}</div>
              )}
            </div>
          )}

          <div className="quiz-actions">
            {!feedback ? (
              <button className="primary" type="button" onClick={submitAnswer}>
                Check Answer
              </button>
            ) : (
              <button className="primary" type="button" onClick={nextQuestion}>
                {index === questions.length - 1 ? 'See Results' : 'Next Question'}
              </button>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <PaintQuiz />
  </React.StrictMode>
);
