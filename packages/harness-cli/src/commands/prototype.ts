// ============================================================================
// Prototype Command - Generate and serve HTML prototypes
// ============================================================================

import chalk from 'chalk';
import ora from 'ora';
import { createServer } from 'http';
import { readFile, writeFile, readdir, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { join, extname, basename } from 'path';
import {
  findProjectRoot,
  updateCurrentPhase,
  getAgentRunner,
} from '@harness/core';

const PROTOTYPES_DIR = 'prototypes/screens';
const DESIGN_SYSTEM_DIR = 'design-system';

interface PrototypeOptions {
  serve?: boolean;
  port?: string;
  initDesignSystem?: boolean;
  screen?: string;
}

export async function prototypeCommand(options: PrototypeOptions): Promise<void> {
  const projectRoot = findProjectRoot();

  if (!projectRoot) {
    console.log(chalk.red('Error: Not in a harness project.'));
    console.log(chalk.gray('Run'), chalk.white('harness init'), chalk.gray('to initialize.'));
    return;
  }

  // Update phase
  await updateCurrentPhase(projectRoot, 'prototype');

  console.log();
  console.log(chalk.bold('🎨 Prototyping'));
  console.log();

  if (options.initDesignSystem) {
    await initializeDesignSystem(projectRoot);
    return;
  }

  if (options.serve) {
    await servePrototypes(projectRoot, parseInt(options.port || '3000', 10));
    return;
  }

  if (options.screen) {
    await generateScreen(projectRoot, options.screen);
    return;
  }

  // Default: generate prototypes based on discovery/synthesis
  await generatePrototypes(projectRoot);
}

async function initializeDesignSystem(projectRoot: string): Promise<void> {
  const spinner = ora('Initializing design system...').start();

  const designDir = join(projectRoot, DESIGN_SYSTEM_DIR);
  const tokensDir = join(designDir, 'tokens');

  await mkdir(tokensDir, { recursive: true });

  // Create default design tokens
  const tokens = {
    colors: {
      primary: {
        50: '#eff6ff',
        100: '#dbeafe',
        200: '#bfdbfe',
        300: '#93c5fd',
        400: '#60a5fa',
        500: '#3b82f6',
        600: '#2563eb',
        700: '#1d4ed8',
        800: '#1e40af',
        900: '#1e3a8a',
      },
      gray: {
        50: '#f9fafb',
        100: '#f3f4f6',
        200: '#e5e7eb',
        300: '#d1d5db',
        400: '#9ca3af',
        500: '#6b7280',
        600: '#4b5563',
        700: '#374151',
        800: '#1f2937',
        900: '#111827',
      },
      success: '#10b981',
      warning: '#f59e0b',
      error: '#ef4444',
    },
    typography: {
      fontFamily: {
        sans: 'Inter, system-ui, -apple-system, sans-serif',
        mono: 'JetBrains Mono, Consolas, monospace',
      },
      fontSize: {
        xs: '0.75rem',
        sm: '0.875rem',
        base: '1rem',
        lg: '1.125rem',
        xl: '1.25rem',
        '2xl': '1.5rem',
        '3xl': '1.875rem',
        '4xl': '2.25rem',
      },
      lineHeight: {
        tight: 1.25,
        normal: 1.5,
        relaxed: 1.75,
      },
    },
    spacing: {
      px: '1px',
      0: '0',
      1: '0.25rem',
      2: '0.5rem',
      3: '0.75rem',
      4: '1rem',
      5: '1.25rem',
      6: '1.5rem',
      8: '2rem',
      10: '2.5rem',
      12: '3rem',
      16: '4rem',
    },
    borderRadius: {
      none: '0',
      sm: '0.125rem',
      DEFAULT: '0.25rem',
      md: '0.375rem',
      lg: '0.5rem',
      xl: '0.75rem',
      '2xl': '1rem',
      full: '9999px',
    },
    shadows: {
      sm: '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
      DEFAULT: '0 1px 3px 0 rgba(0, 0, 0, 0.1)',
      md: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
      lg: '0 10px 15px -3px rgba(0, 0, 0, 0.1)',
      xl: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
    },
  };

  await writeFile(
    join(tokensDir, 'tokens.json'),
    JSON.stringify(tokens, null, 2),
    'utf-8'
  );

  // Generate CSS variables
  const cssVars = generateCSSVariables(tokens);
  await writeFile(join(tokensDir, 'tokens.css'), cssVars, 'utf-8');

  spinner.succeed('Design system initialized');

  console.log();
  console.log(chalk.gray('Created:'));
  console.log(chalk.gray('  design-system/tokens/tokens.json'));
  console.log(chalk.gray('  design-system/tokens/tokens.css'));
  console.log();
}

function generateCSSVariables(tokens: any): string {
  const lines: string[] = [':root {'];

  // Colors
  for (const [colorName, colorValues] of Object.entries(tokens.colors)) {
    if (typeof colorValues === 'string') {
      lines.push(`  --color-${colorName}: ${colorValues};`);
    } else {
      for (const [shade, value] of Object.entries(colorValues as Record<string, string>)) {
        lines.push(`  --color-${colorName}-${shade}: ${value};`);
      }
    }
  }

  // Typography
  for (const [key, value] of Object.entries(tokens.typography.fontFamily)) {
    lines.push(`  --font-${key}: ${value};`);
  }
  for (const [key, value] of Object.entries(tokens.typography.fontSize)) {
    lines.push(`  --text-${key}: ${value};`);
  }

  // Spacing
  for (const [key, value] of Object.entries(tokens.spacing)) {
    lines.push(`  --spacing-${key}: ${value};`);
  }

  // Border radius
  for (const [key, value] of Object.entries(tokens.borderRadius)) {
    const name = key === 'DEFAULT' ? 'default' : key;
    lines.push(`  --radius-${name}: ${value};`);
  }

  // Shadows
  for (const [key, value] of Object.entries(tokens.shadows)) {
    const name = key === 'DEFAULT' ? 'default' : key;
    lines.push(`  --shadow-${name}: ${value};`);
  }

  lines.push('}');

  return lines.join('\n');
}

async function servePrototypes(projectRoot: string, port: number): Promise<void> {
  const prototypesDir = join(projectRoot, PROTOTYPES_DIR);

  if (!existsSync(prototypesDir)) {
    console.log(chalk.yellow('No prototypes found.'));
    console.log(chalk.gray('Run'), chalk.white('harness prototype'), chalk.gray('to generate prototypes.'));
    return;
  }

  const files = await readdir(prototypesDir);
  const htmlFiles = files.filter(f => f.endsWith('.html'));

  if (htmlFiles.length === 0) {
    console.log(chalk.yellow('No HTML prototypes found.'));
    return;
  }

  const server = createServer(async (req, res) => {
    const url = req.url || '/';

    if (url === '/' || url === '/index.html') {
      // Serve index page listing all prototypes
      const links = htmlFiles
        .map(f => `<li><a href="/${f}">${f.replace('.html', '')}</a></li>`)
        .join('\n');

      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(`
<!DOCTYPE html>
<html>
<head>
  <title>Prototypes</title>
  <style>
    body { font-family: system-ui; max-width: 600px; margin: 50px auto; padding: 20px; }
    h1 { color: #333; }
    ul { list-style: none; padding: 0; }
    li { margin: 10px 0; }
    a { color: #3b82f6; text-decoration: none; font-size: 1.1em; }
    a:hover { text-decoration: underline; }
  </style>
</head>
<body>
  <h1>🎨 Prototypes</h1>
  <ul>${links}</ul>
</body>
</html>`);
      return;
    }

    // Serve prototype file
    const filename = url.replace(/^\//, '');
    const filepath = join(prototypesDir, filename);

    if (existsSync(filepath)) {
      const content = await readFile(filepath, 'utf-8');
      const contentType = extname(filename) === '.css' ? 'text/css' : 'text/html';
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(content);
    } else {
      res.writeHead(404);
      res.end('Not found');
    }
  });

  server.listen(port, () => {
    console.log(chalk.green('✓'), `Serving prototypes at`, chalk.cyan(`http://localhost:${port}`));
    console.log();
    console.log(chalk.gray('Available prototypes:'));
    for (const file of htmlFiles) {
      console.log(chalk.gray(`  - http://localhost:${port}/${file}`));
    }
    console.log();
    console.log(chalk.gray('Press Ctrl+C to stop.'));
  });

  // Keep process alive
  await new Promise(() => {});
}

async function generateScreen(projectRoot: string, screenName: string): Promise<void> {
  const spinner = ora(`Generating ${screenName} prototype...`).start();

  const runner = getAgentRunner(projectRoot);

  // Load context
  const researchDir = join(projectRoot, '.harness/research');
  let context = '';

  if (existsSync(join(researchDir, 'synthesis.yaml'))) {
    context += await readFile(join(researchDir, 'synthesis.yaml'), 'utf-8');
  } else if (existsSync(join(researchDir, 'discovery.yaml'))) {
    context += await readFile(join(researchDir, 'discovery.yaml'), 'utf-8');
  }

  const prompt = `Create an HTML prototype for the "${screenName}" screen.

Context:
${context}

Requirements:
1. Create a single HTML file with inline CSS
2. Use modern, clean design with good UX
3. Make it responsive (mobile-friendly)
4. Use semantic HTML elements
5. Include realistic placeholder content
6. Add basic interactivity with vanilla JS where appropriate

Create the file and show me the result.`;

  try {
    const result = await runner.runPrint('prototype', prompt, { projectRoot });

    spinner.stop();

    if (result.success) {
      // Extract HTML from response
      const htmlMatch = result.output.match(/```html\n([\s\S]*?)\n```/);

      if (htmlMatch) {
        const prototypesDir = join(projectRoot, PROTOTYPES_DIR);
        await mkdir(prototypesDir, { recursive: true });

        const filename = screenName.toLowerCase().replace(/\s+/g, '-') + '.html';
        await writeFile(join(prototypesDir, filename), htmlMatch[1], 'utf-8');

        console.log(chalk.green('✓'), `Created ${filename}`);
        console.log(chalk.gray(`   prototypes/screens/${filename}`));
      } else {
        console.log(chalk.yellow('⚠️'), 'No HTML block found in response');
        console.log(result.output);
      }
    } else {
      console.log(chalk.red('✗'), 'Failed to generate prototype');
      console.log(chalk.gray(result.error));
    }
  } catch (error) {
    spinner.fail('Prototype generation failed');
    throw error;
  }
}

async function generatePrototypes(projectRoot: string): Promise<void> {
  const spinner = ora('Analyzing requirements for prototypes...').start();

  const runner = getAgentRunner(projectRoot);

  // Load context
  const researchDir = join(projectRoot, '.harness/research');
  let context = '';

  for (const file of ['discovery.yaml', 'synthesis.yaml']) {
    const path = join(researchDir, file);
    if (existsSync(path)) {
      context += `\n## ${file}\n`;
      context += await readFile(path, 'utf-8');
    }
  }

  if (!context) {
    spinner.fail('No discovery or synthesis data found');
    console.log(chalk.gray('Run'), chalk.white('harness 02-discover'), chalk.gray('first.'));
    return;
  }

  spinner.text = 'Generating prototypes...';

  const prompt = `Based on the following project context, create HTML prototypes for the key screens:

${context}

Create 3-5 prototype screens that demonstrate the core user flows. For each screen:
1. Create a single HTML file with inline CSS
2. Use modern, clean design
3. Make it responsive
4. Use realistic placeholder content

After creating each file, list what you created.`;

  try {
    const result = await runner.runPrint('prototype', prompt, { projectRoot });

    spinner.stop();

    if (result.success) {
      console.log(chalk.green('✓'), 'Prototypes generated');

      // List created files
      const prototypesDir = join(projectRoot, PROTOTYPES_DIR);
      if (existsSync(prototypesDir)) {
        const files = await readdir(prototypesDir);
        const htmlFiles = files.filter(f => f.endsWith('.html'));

        if (htmlFiles.length > 0) {
          console.log();
          console.log(chalk.gray('Created files:'));
          for (const file of htmlFiles) {
            console.log(chalk.gray(`  prototypes/screens/${file}`));
          }
        }
      }

      console.log();
      console.log(chalk.bold('Next steps:'));
      console.log(chalk.cyan('   Run'), chalk.white('harness prototype --serve'), chalk.cyan('to preview'));
      console.log(chalk.cyan('   Run'), chalk.white('harness 05-plan'), chalk.cyan('to generate requirements'));
    } else {
      console.log(chalk.red('✗'), 'Prototype generation failed');
      console.log(chalk.gray(result.error));
    }
  } catch (error) {
    spinner.fail('Prototype generation failed');
    throw error;
  }
}
