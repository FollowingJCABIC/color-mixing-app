import React, { useEffect, useMemo, useState } from 'react';
import ReactDOM from 'react-dom/client';
import './styles.css';
import './subtractive-math.css';

const clamp255 = (value) => Math.max(0, Math.min(255, Math.round(value)));

const productMix = (colors) => {
  if (!colors.length) return { r: 255, g: 255, b: 255 };
  const mixed = colors.reduce(
    (acc, color) => ({
      r: acc.r * (color.r / 255),
      g: acc.g * (color.g / 255),
      b: acc.b * (color.b / 255),
    }),
    { r: 1, g: 1, b: 1 }
  );
  return {
    r: clamp255(mixed.r * 255),
    g: clamp255(mixed.g * 255),
    b: clamp255(mixed.b * 255),
  };
};

const cmyCoverageMix = (layers) => {
  if (!layers.length) return { r: 255, g: 255, b: 255 };
  const c = 1 - layers.reduce((acc, layer) => acc * (1 - layer.c), 1);
  const m = 1 - layers.reduce((acc, layer) => acc * (1 - layer.m), 1);
  const y = 1 - layers.reduce((acc, layer) => acc * (1 - layer.y), 1);
  return {
    r: clamp255((1 - c) * 255),
    g: clamp255((1 - m) * 255),
    b: clamp255((1 - y) * 255),
  };
};

const odEqualMix = (layers) => {
  if (!layers.length) return { r: 255, g: 255, b: 255 };
  const n = layers.length;
  const transmittance = {
    r: Math.pow(layers.reduce((acc, layer) => acc * layer.r, 1), 1 / n),
    g: Math.pow(layers.reduce((acc, layer) => acc * layer.g, 1), 1 / n),
    b: Math.pow(layers.reduce((acc, layer) => acc * layer.b, 1), 1 / n),
  };
  return {
    r: clamp255(transmittance.r * 255),
    g: clamp255(transmittance.g * 255),
    b: clamp255(transmittance.b * 255),
  };
};

const EXERCISES = [
  {
    id: 'prod-1',
    method: 'Channel Product (RGB Reflectance)',
    title: 'Cyan + Yellow (Ideal Filters)',
    prompt: 'Use R_mix = product(R_i), G_mix = product(G_i), B_mix = product(B_i).',
    given: [
      'Cyan RGB = (0, 255, 255)',
      'Yellow RGB = (255, 255, 0)',
      'Normalize to [0,1], multiply channels, then scale back to 0..255.',
    ],
    expected: productMix([
      { r: 0, g: 255, b: 255 },
      { r: 255, g: 255, b: 0 },
    ]),
    tolerance: 1,
    solution: [
      'R: 0 x 1 = 0',
      'G: 1 x 1 = 1',
      'B: 1 x 0 = 0',
      'Result: (0, 255, 0)',
    ],
  },
  {
    id: 'prod-2',
    method: 'Channel Product (RGB Reflectance)',
    title: 'Magenta + Yellow (Ideal Filters)',
    prompt: 'Apply the same per-channel product method.',
    given: ['Magenta RGB = (255, 0, 255)', 'Yellow RGB = (255, 255, 0)'],
    expected: productMix([
      { r: 255, g: 0, b: 255 },
      { r: 255, g: 255, b: 0 },
    ]),
    tolerance: 1,
    solution: ['R: 1 x 1 = 1', 'G: 0 x 1 = 0', 'B: 1 x 0 = 0', 'Result: (255, 0, 0)'],
  },
  {
    id: 'cmy-1',
    method: 'CMY Coverage Union',
    title: 'Two-Pigment Coverage Mix',
    prompt: 'Use C_mix = 1 - product(1 - C_i) and same for M, Y.',
    given: [
      'Pigment A: C=0.60 M=0.10 Y=0.20',
      'Pigment B: C=0.20 M=0.50 Y=0.10',
      'Then RGB = (1-C, 1-M, 1-Y) x 255',
    ],
    expected: cmyCoverageMix([
      { c: 0.6, m: 0.1, y: 0.2 },
      { c: 0.2, m: 0.5, y: 0.1 },
    ]),
    tolerance: 2,
    solution: [
      'C_mix = 1 - (0.4 x 0.8) = 0.68 => R = 0.32 x 255 = 82',
      'M_mix = 1 - (0.9 x 0.5) = 0.55 => G = 0.45 x 255 = 115',
      'Y_mix = 1 - (0.8 x 0.9) = 0.28 => B = 0.72 x 255 = 184',
      'Result: (82, 115, 184)',
    ],
  },
  {
    id: 'cmy-2',
    method: 'CMY Coverage Union',
    title: 'Warm Earth Mix',
    prompt: 'Repeat coverage union and convert back to RGB.',
    given: ['Pigment A: C=0.40 M=0.20 Y=0.70', 'Pigment B: C=0.10 M=0.40 Y=0.20'],
    expected: cmyCoverageMix([
      { c: 0.4, m: 0.2, y: 0.7 },
      { c: 0.1, m: 0.4, y: 0.2 },
    ]),
    tolerance: 2,
    solution: [
      'C_mix = 1 - (0.6 x 0.9) = 0.46 => R = 138',
      'M_mix = 1 - (0.8 x 0.6) = 0.52 => G = 122',
      'Y_mix = 1 - (0.3 x 0.8) = 0.76 => B = 61',
      'Result: (138, 122, 61)',
    ],
  },
  {
    id: 'od-1',
    method: 'Optical Density (Equal Weights)',
    title: 'Geometric Mean of Transmittance',
    prompt: 'For equal weights, OD averaging equals geometric mean in transmittance.',
    given: [
      'Layer A transmittance: R=0.81 G=0.36 B=0.49',
      'Layer B transmittance: R=0.49 G=0.64 B=0.25',
      'T_mix = sqrt(T_A x T_B), then RGB = T_mix x 255',
    ],
    expected: odEqualMix([
      { r: 0.81, g: 0.36, b: 0.49 },
      { r: 0.49, g: 0.64, b: 0.25 },
    ]),
    tolerance: 2,
    solution: [
      'R_mix = sqrt(0.81 x 0.49) = 0.63 => 161',
      'G_mix = sqrt(0.36 x 0.64) = 0.48 => 122',
      'B_mix = sqrt(0.49 x 0.25) = 0.35 => 89',
      'Result: (161, 122, 89)',
    ],
  },
];

const rgbToCss = ({ r, g, b }) => `rgb(${r} ${g} ${b})`;
const rgbToHex = ({ r, g, b }) =>
  `#${[r, g, b]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;

function Latex({ expr, block = false }) {
  const [html, setHtml] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const katex = window.katex;
    if (!katex?.renderToString) {
      setHtml('');
      return;
    }

    try {
      const rendered = katex.renderToString(expr, {
        displayMode: block,
        throwOnError: false,
        strict: 'ignore',
      });
      setHtml(rendered);
    } catch {
      setHtml('');
    }
  }, [expr, block]);

  if (!html) {
    return <code className={block ? 'latex-fallback' : 'latex-fallback-inline'}>{expr}</code>;
  }

  return (
    <span
      className={block ? 'latex-block' : 'latex-inline'}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

function FormulaSheet() {
  return (
    <section className="panel formula-sheet" style={{ '--accent': 'var(--accent-sub)' }}>
      <div className="panel-header">
        <div>
          <h2>Subtractive Formula Sheet</h2>
          <p>Three paper-friendly models with increasing physical realism.</p>
        </div>
        <span className="panel-tag">reference</span>
      </div>

      <div className="math-cards">
        <article className="math-card">
          <h3>1) Channel Product</h3>
          <Latex block expr={String.raw`R_{\text{mix}}=\prod_i R_i`} />
          <Latex block expr={String.raw`G_{\text{mix}}=\prod_i G_i`} />
          <Latex block expr={String.raw`B_{\text{mix}}=\prod_i B_i`} />
          <p>Use when layers behave like ideal RGB filters. Fastest hand-calculation model.</p>
        </article>

        <article className="math-card">
          <h3>2) CMY Coverage Union</h3>
          <Latex block expr={String.raw`C_{\text{mix}}=1-\prod_i(1-C_i)`} />
          <Latex block expr={String.raw`M_{\text{mix}}=1-\prod_i(1-M_i)`} />
          <Latex block expr={String.raw`Y_{\text{mix}}=1-\prod_i(1-Y_i)`} />
          <Latex
            block
            expr={String.raw`\text{RGB}=((1-C_{\text{mix}}),(1-M_{\text{mix}}),(1-Y_{\text{mix}}))\times 255`}
          />
          <p>Better for paint-style layering where coverage accumulates.</p>
        </article>

        <article className="math-card">
          <h3>3) Optical Density Average</h3>
          <Latex block expr={String.raw`\operatorname{OD}=-\log_{10}(T)`} />
          <Latex
            block
            expr={String.raw`\operatorname{OD}_{\text{mix}}=\frac{\sum_i w_i\operatorname{OD}_i}{\sum_i w_i}`}
          />
          <Latex block expr={String.raw`T_{\text{mix}}=10^{-\operatorname{OD}_{\text{mix}}}`} />
          <p>Most physically motivated route for weighted pigment layers and filtering.</p>
        </article>
      </div>

      <section className="symbol-guide">
        <h3>Symbol Definitions</h3>
        <p className="symbol-intro">Each symbol has a simple meaning first, then the formal meaning.</p>
        <div className="symbol-grid">
          <div className="symbol-row">
            <Latex expr={String.raw`i`} />
            <span>
              <strong>Simple:</strong> which paint layer you are talking about.
              <br />
              <strong>Formal:</strong> layer index used in sums/products.
            </span>
          </div>
          <div className="symbol-row">
            <Latex expr={String.raw`R_i,\ G_i,\ B_i`} />
            <span>
              <strong>Simple:</strong> how much red, green, and blue light gets through layer i.
              <br />
              <strong>Formal:</strong> normalized channel transmittance/reflectance in [0,1].
            </span>
          </div>
          <div className="symbol-row">
            <Latex expr={String.raw`R_{\text{mix}},\ G_{\text{mix}},\ B_{\text{mix}}`} />
            <span>
              <strong>Simple:</strong> the mixed red, green, and blue after combining layers.
              <br />
              <strong>Formal:</strong> mixed channel values before 8-bit RGB output conversion.
            </span>
          </div>
          <div className="symbol-row">
            <Latex expr={String.raw`C_i,\ M_i,\ Y_i`} />
            <span>
              <strong>Simple:</strong> how much cyan, magenta, and yellow ink/paint is in layer i.
              <br />
              <strong>Formal:</strong> CMY coverage fractions in [0,1].
            </span>
          </div>
          <div className="symbol-row">
            <Latex expr={String.raw`C_{\text{mix}},\ M_{\text{mix}},\ Y_{\text{mix}}`} />
            <span>
              <strong>Simple:</strong> final cyan, magenta, and yellow amount after stacking layers.
              <br />
              <strong>Formal:</strong> combined CMY coverage after all layers are applied.
            </span>
          </div>
          <div className="symbol-row">
            <Latex expr={String.raw`T`} />
            <span>
              <strong>Simple:</strong> the part of light that survives the layer.
              <br />
              <strong>Formal:</strong> transmittance fraction in [0,1].
            </span>
          </div>
          <div className="symbol-row">
            <Latex expr={String.raw`\operatorname{OD}`} />
            <span>
              <strong>Simple:</strong> how strongly a layer blocks light.
              <br />
              <strong>Formal:</strong> optical density, <code>OD = -log10(T)</code>.
            </span>
          </div>
          <div className="symbol-row">
            <Latex expr={String.raw`w_i`} />
            <span>
              <strong>Simple:</strong> how much influence layer i should have in the mix.
              <br />
              <strong>Formal:</strong> weighting coefficient in weighted OD averaging.
            </span>
          </div>
          <div className="symbol-row">
            <Latex expr={String.raw`\prod_i`} />
            <span>
              <strong>Simple:</strong> multiply values from every layer.
              <br />
              <strong>Formal:</strong> product operator over index i.
            </span>
          </div>
          <div className="symbol-row">
            <Latex expr={String.raw`\sum_i`} />
            <span>
              <strong>Simple:</strong> add values from every layer.
              <br />
              <strong>Formal:</strong> summation operator over index i.
            </span>
          </div>
        </div>
      </section>
    </section>
  );
}

function WorkedExample() {
  return (
    <section className="panel worked-example" style={{ '--accent': 'var(--accent-sub)' }}>
      <div className="panel-header">
        <div>
          <h2>Worked Example (Pencil Workflow)</h2>
          <p>CMY coverage union with one fully solved mix.</p>
        </div>
        <span className="panel-tag">walkthrough</span>
      </div>

      <ol className="example-steps">
        <li>Given A: C=0.60 M=0.10 Y=0.20 and B: C=0.20 M=0.50 Y=0.10.</li>
        <li>
          Compute
          <Latex expr={String.raw`C_{\text{mix}}=1-(1-0.60)(1-0.20)=1-(0.40\times0.80)=0.68`} />
          .
        </li>
        <li>
          Compute
          <Latex expr={String.raw`M_{\text{mix}}=1-(0.90\times0.50)=0.55`} />
          .
        </li>
        <li>
          Compute
          <Latex expr={String.raw`Y_{\text{mix}}=1-(0.80\times0.90)=0.28`} />
          .
        </li>
        <li>Convert to RGB: R=(1-0.68)x255=82, G=(1-0.55)x255=115, B=(1-0.28)x255=184.</li>
      </ol>

      <div className="example-result">
        <div className="example-swatch" style={{ background: 'rgb(82 115 184)' }} />
        <div>
          <strong>Result:</strong> <code>(82, 115, 184)</code> <code>#5273B8</code>
        </div>
      </div>
    </section>
  );
}

function ExerciseCard({ exercise, answer, onChange, onCheck, onToggleSolution, result, showSolution }) {
  const expectedHex = useMemo(() => rgbToHex(exercise.expected), [exercise.expected]);

  return (
    <article className="exercise-card">
      <div className="exercise-header">
        <div>
          <h3>{exercise.title}</h3>
          <p>{exercise.method}</p>
        </div>
        <span className="panel-tag">exercise</span>
      </div>

      <p className="exercise-prompt">{exercise.prompt}</p>

      <ul className="exercise-given">
        {exercise.given.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>

      <div className="answer-row">
        <label>
          R
          <input
            type="number"
            min="0"
            max="255"
            value={answer.r}
            onChange={(event) => onChange('r', event.target.value)}
          />
        </label>
        <label>
          G
          <input
            type="number"
            min="0"
            max="255"
            value={answer.g}
            onChange={(event) => onChange('g', event.target.value)}
          />
        </label>
        <label>
          B
          <input
            type="number"
            min="0"
            max="255"
            value={answer.b}
            onChange={(event) => onChange('b', event.target.value)}
          />
        </label>
      </div>

      <div className="exercise-actions">
        <button className="secondary" type="button" onClick={onCheck}>Check answer</button>
        <button className="secondary" type="button" onClick={onToggleSolution}>
          {showSolution ? 'Hide solution' : 'Show solution'}
        </button>
      </div>

      {result && (
        <div className={`exercise-feedback ${result.correct ? 'pass' : 'fail'}`}>
          <span>{result.correct ? 'Correct' : 'Not yet'}: expected near {expectedHex}</span>
          <div className="feedback-swatch" style={{ background: rgbToCss(exercise.expected) }} />
        </div>
      )}

      {showSolution && (
        <div className="solution-block">
          {exercise.solution.map((step) => (
            <div key={step}>{step}</div>
          ))}
        </div>
      )}
    </article>
  );
}

function SubtractiveMathPage() {
  const [answers, setAnswers] = useState(() =>
    Object.fromEntries(EXERCISES.map((exercise) => [exercise.id, { r: '', g: '', b: '' }]))
  );
  const [results, setResults] = useState({});
  const [openSolutions, setOpenSolutions] = useState({});

  const completed = useMemo(
    () => Object.values(results).filter((result) => result.correct).length,
    [results]
  );

  const setChannel = (id, channel, value) => {
    setAnswers((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        [channel]: value,
      },
    }));
  };

  const checkExercise = (exercise) => {
    const answer = answers[exercise.id] ?? { r: '', g: '', b: '' };
    const parsed = {
      r: Number(answer.r),
      g: Number(answer.g),
      b: Number(answer.b),
    };

    if (![parsed.r, parsed.g, parsed.b].every((v) => Number.isFinite(v))) {
      setResults((prev) => ({
        ...prev,
        [exercise.id]: { correct: false, reason: 'Enter numeric RGB values first.' },
      }));
      return;
    }

    const delta = Math.max(
      Math.abs(parsed.r - exercise.expected.r),
      Math.abs(parsed.g - exercise.expected.g),
      Math.abs(parsed.b - exercise.expected.b)
    );

    setResults((prev) => ({
      ...prev,
      [exercise.id]: {
        correct: delta <= exercise.tolerance,
        reason:
          delta <= exercise.tolerance
            ? 'Within tolerance.'
            : `Largest channel error is ${delta}; tolerance is ${exercise.tolerance}.`,
      },
    }));
  };

  const toggleSolution = (id) => {
    setOpenSolutions((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  return (
    <div className="app subtractive-math">
      <header className="hero">
        <h1>Subtractive Math Lab</h1>
        <p>Practice paper-based color-mix calculations with formulas, worked examples, and auto-checked exercises.</p>
        <div className="chips">
          <span className="chip">Pencil-and-paper workflow</span>
          <span className="chip">CMY + OD formulas</span>
          <span className="chip">Exercise checker</span>
        </div>
        <div className="hero-actions">
          <a className="secondary" href="/">Back to Paint Studio</a>
          <a className="secondary" href="/paint-quiz.html">Open Paint Quiz</a>
        </div>
      </header>

      <FormulaSheet />
      <WorkedExample />

      <section className="panel exercises-panel" style={{ '--accent': 'var(--accent-sub)' }}>
        <div className="panel-header">
          <div>
            <h2>Practice Exercises</h2>
            <p>Compute by hand, then verify your RGB result.</p>
          </div>
          <span className="panel-tag">{completed}/{EXERCISES.length} correct</span>
        </div>

        <div className="exercise-grid">
          {EXERCISES.map((exercise) => (
            <ExerciseCard
              key={exercise.id}
              exercise={exercise}
              answer={answers[exercise.id]}
              result={results[exercise.id]}
              showSolution={Boolean(openSolutions[exercise.id])}
              onChange={(channel, value) => setChannel(exercise.id, channel, value)}
              onCheck={() => checkExercise(exercise)}
              onToggleSolution={() => toggleSolution(exercise.id)}
            />
          ))}
        </div>
      </section>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <SubtractiveMathPage />
  </React.StrictMode>
);
