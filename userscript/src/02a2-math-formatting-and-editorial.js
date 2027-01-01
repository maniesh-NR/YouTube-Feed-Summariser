  const SUPERSCRIPT_CHAR_MAP = {
    '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
    '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
    '+': '⁺', '-': '⁻', '=': '⁼', '(': '⁽', ')': '⁾',
    n: 'ⁿ', i: 'ⁱ'
  };

  const SUBSCRIPT_CHAR_MAP = {
    '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄',
    '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
    '+': '₊', '-': '₋', '=': '₌', '(': '₍', ')': '₎',
    a: 'ₐ', e: 'ₑ', o: 'ₒ', x: 'ₓ', h: 'ₕ',
    k: 'ₖ', l: 'ₗ', m: 'ₘ', n: 'ₙ', p: 'ₚ',
    s: 'ₛ', t: 'ₜ'
  };

  const LATEX_COMMAND_REPLACEMENTS = [
    [/\\(?:text|mathrm|textbf|textit|mathbf|mathit|mathsf|mathtt|ce|units|operatorname)\{([^{}]*)\}/g, '$1'],
    [/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '$1/$2'],
    [/\\sqrt\{([^{}]+)\}/g, '√$1'],
    [/\\(?:approx|asymp)\b/g, '≈'],
    [/\\simeq\b/g, '≃'],
    [/\\cong\b/g, '≅'],
    [/\\equiv\b/g, '≡'],
    [/\\sim\b/g, '~'],
    [/\\pm\b/g, '±'],
    [/\\mp\b/g, '∓'],
    [/\\times\b/g, '×'],
    [/\\cdot\b/g, '·'],
    [/\\div\b/g, '÷'],
    [/\\(?:leq|le)\b/g, '≤'],
    [/\\(?:geq|ge)\b/g, '≥'],
    [/\\(?:neq|ne)\b/g, '≠'],
    [/\\ll\b/g, '≪'],
    [/\\gg\b/g, '≫'],
    [/\\(?:rightarrow|to)\b/g, '→'],
    [/\\(?:leftarrow|gets)\b/g, '←'],
    [/\\leftrightarrow\b/g, '↔'],
    [/\\(?:Rightarrow|implies)\b/g, '⇒'],
    [/\\(?:Leftrightarrow|iff)\b/g, '⇔'],
    [/\\infty\b/g, '∞'],
    [/\\partial\b/g, '∂'],
    [/\\nabla\b/g, '∇'],
    [/\\sum\b/g, '∑'],
    [/\\prod\b/g, '∏'],
    [/\\int\b/g, '∫'],
    [/\\propto\b/g, '∝'],
    [/\\in\b/g, '∈'],
    [/\\notin\b/g, '∉'],
    [/\\subseteq\b/g, '⊆'],
    [/\\subset\b/g, '⊂'],
    [/\\cup\b/g, '∪'],
    [/\\cap\b/g, '∩'],
    [/\\emptyset\b/g, '∅'],
    [/\\forall\b/g, '∀'],
    [/\\exists\b/g, '∃'],
    [/\\therefore\b/g, '∴'],
    [/\\because\b/g, '∵'],
    [/\\angle\b/g, '∠'],
    [/\\triangle\b/g, '△'],
    [/\\(?:degree|deg|circ)\b/g, '°'],
    [/\\alpha\b/g, 'α'],
    [/\\beta\b/g, 'β'],
    [/\\gamma\b/g, 'γ'],
    [/\\delta\b/g, 'δ'],
    [/\\(?:varepsilon|epsilon)\b/g, 'ε'],
    [/\\zeta\b/g, 'ζ'],
    [/\\eta\b/g, 'η'],
    [/\\(?:vartheta|theta)\b/g, 'θ'],
    [/\\iota\b/g, 'ι'],
    [/\\kappa\b/g, 'κ'],
    [/\\lambda\b/g, 'λ'],
    [/\\(?:mu|micro)\b/g, 'μ'],
    [/\\nu\b/g, 'ν'],
    [/\\xi\b/g, 'ξ'],
    [/\\pi\b/g, 'π'],
    [/\\rho\b/g, 'ρ'],
    [/\\sigma\b/g, 'σ'],
    [/\\tau\b/g, 'τ'],
    [/\\upsilon\b/g, 'υ'],
    [/\\(?:varphi|phi)\b/g, 'φ'],
    [/\\chi\b/g, 'χ'],
    [/\\psi\b/g, 'ψ'],
    [/\\omega\b/g, 'ω'],
    [/\\Gamma\b/g, 'Γ'],
    [/\\Delta\b/g, 'Δ'],
    [/\\Theta\b/g, 'Θ'],
    [/\\Lambda\b/g, 'Λ'],
    [/\\Xi\b/g, 'Ξ'],
    [/\\Pi\b/g, 'Π'],
    [/\\Sigma\b/g, 'Σ'],
    [/\\Phi\b/g, 'Φ'],
    [/\\Psi\b/g, 'Ψ'],
    [/\\Omega\b/g, 'Ω'],
    [/\\hbar\b/g, 'ℏ'],
    [/\\ell\b/g, 'ℓ'],
    [/\\AA\b/g, 'Å'],
    [/\\%/g, '%'],
    [/\\\$/g, '$'],
    [/\\&/g, '&'],
    [/\\(?:left|right)\b/g, ''],
    [/\\[,;:! ]/g, ' ']
  ];

  function mapUnicodeScript(raw, map, fallbackPrefix) {
    const chars = Array.from(raw);
    if (chars.length > 0 && chars.every((ch) => map[ch] !== undefined)) {
      return chars.map((ch) => map[ch]).join('');
    }
    return raw.length > 1 ? `${fallbackPrefix}(${raw})` : `${fallbackPrefix}${raw}`;
  }

  function convertLatexFragment(fragment) {
    let out = fragment.trim();
    out = out.replace(/\^\s*\{\s*\\(?:circ|degree|deg)\s*\}/g, '°');
    out = out.replace(/\^\s*\\(?:circ|degree|deg)\b/g, '°');
    for (let pass = 0; pass < 3; pass++) {
      const prev = out;
      for (const [re, rep] of LATEX_COMMAND_REPLACEMENTS) {
        out = out.replace(re, rep);
      }
      if (out === prev) break;
    }
    out = out.replace(/\^\{([^{}]+)\}/g, (_m, inner) => mapUnicodeScript(inner, SUPERSCRIPT_CHAR_MAP, '^'));
    out = out.replace(/\^([0-9+\-=ni])/g, (_m, ch) => SUPERSCRIPT_CHAR_MAP[ch] || `^${ch}`);
    out = out.replace(/_\{([^{}]+)\}/g, (_m, inner) => mapUnicodeScript(inner, SUBSCRIPT_CHAR_MAP, '_'));
    out = out.replace(/_([0-9+\-=aehklmnopstx])/g, (_m, ch) => SUBSCRIPT_CHAR_MAP[ch] || `_${ch}`);
    out = out.replace(/\{([^{}]*)\}/g, '$1');
    out = out.replace(/\s*°\s*/g, '°');
    out = out.replace(/\s{2,}/g, ' ').trim();
    return out;
  }

  function formatMathSymbolsInText(text) {
    if (!text) return '';
    let out = String(text);

    out = out.replace(/\$\$([\s\S]+?)\$\$/g, (_m, inner) => convertLatexFragment(inner));
    out = out.replace(/\\\[([\s\S]+?)\\\]/g, (_m, inner) => convertLatexFragment(inner));
    out = out.replace(/\\\(([^\n]+?)\\\)/g, (_m, inner) => convertLatexFragment(inner));

    out = out.replace(/\$([^$\n]+?)\$/g, (match, inner) => {
      if (!inner || /^\s|\s$/.test(inner)) return match;
      const hasMathSignal =
        /[\\^{}_=<>~±×÷≈≠≤≥°]/.test(inner) ||
        /^[A-Za-z](?:\d+|['’])?$/.test(inner);
      if (!hasMathSignal) return match;
      return convertLatexFragment(inner);
    });

    out = out.replace(/\^\s*\{\s*\\(?:circ|degree|deg)\s*\}/g, '°');
    out = out.replace(/\^\s*\\(?:circ|degree|deg)\b/g, '°');
    if (/\\(?:text|mathrm|textbf|textit|ce|approx|pm|times|div|leq|geq|neq|degree|circ|alpha|beta|gamma|delta|theta|lambda|mu|pi|sigma|omega|Delta|Sigma|Omega)\b/.test(out)) {
      for (const [re, rep] of LATEX_COMMAND_REPLACEMENTS) {
        out = out.replace(re, rep);
      }
      out = out.replace(/\s*°\s*/g, '°');
    }

    return out;
  }

  function stripInlineMarkdown(str) {
    if (!str) return '';
    return formatMathSymbolsInText(str)
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/_([^_]+)_/g, '$1')
      .replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]*\]\]/gi, '')
      .trim();
  }

  function parseCleanEditorialBlocks(text) {
    if (!text) return [];
    let clean = text.replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]*\]\]/gi, '');
    clean = clean.replace(/^[-*_]{3,}\s*$/gm, '');
    const lines = clean.split('\n');
    const blocks = [];

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) continue;

      // Heading (## or ###)
      if (trimmed.startsWith('#')) {
        const level = (trimmed.match(/^#+/) || [''])[0].length;
        const title = stripInlineMarkdown(trimmed.slice(level));
        blocks.push({
          type: level <= 2 ? 'heading' : 'subheading',
          text: title
        });
        continue;
      }

      // Bullet point
      const bulletMatch = /^[-*•]\s+(.+)$/.exec(trimmed);
      if (bulletMatch) {
        blocks.push({
          type: 'bullet',
          text: stripInlineMarkdown(bulletMatch[1])
        });
        continue;
      }

      // Numbered list
      const numMatch = /^(\d+)\.\s+(.+)$/.exec(trimmed);
      if (numMatch) {
        blocks.push({
          type: 'numbered',
          number: numMatch[1],
          text: stripInlineMarkdown(numMatch[2])
        });
        continue;
      }

      // Transcript timestamp line: [01:15] text or [1:02:30] text
      const tsMatch = /^\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]\s*(.*)$/.exec(trimmed);
      if (tsMatch) {
        const tsStr = trimmed.slice(0, trimmed.indexOf(']') + 1);
        const rest = trimmed.slice(tsStr.length).trim();
        blocks.push({
          type: 'transcript_line',
          ts: tsStr,
          text: stripInlineMarkdown(rest)
        });
        continue;
      }

      // Regular paragraph
      blocks.push({
        type: 'p',
        text: stripInlineMarkdown(trimmed)
      });
    }
    return blocks;
  }
