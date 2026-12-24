// ============================================================================
// Analyze Command - Market and competitive analysis
// ============================================================================

import chalk from 'chalk';
import ora from 'ora';
import { writeFile, readFile, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';
import {
  findProjectRoot,
  updateCurrentPhase,
  getAgentRunner,
  PROMPT_TEMPLATES,
} from '@harness/core';

const RESEARCH_DIR = '.harness/research';

interface AnalyzeOptions {
  market?: boolean;
  competitive?: boolean;
  full?: boolean;
}

export async function analyzeCommand(options: AnalyzeOptions): Promise<void> {
  const projectRoot = findProjectRoot();

  if (!projectRoot) {
    console.log(chalk.red('Error: Not in a harness project.'));
    console.log(chalk.gray('Run'), chalk.white('harness init'), chalk.gray('to initialize.'));
    return;
  }

  // Check for discovery data
  const discoveryPath = join(projectRoot, RESEARCH_DIR, 'discovery.yaml');
  if (!existsSync(discoveryPath)) {
    console.log(chalk.yellow('⚠️  No discovery data found.'));
    console.log(chalk.gray('   Run'), chalk.white('harness 02-discover'), chalk.gray('first.'));
    return;
  }

  // Update phase
  await updateCurrentPhase(projectRoot, 'analyze');

  console.log();
  console.log(chalk.bold('📊 Market & Competitive Analysis'));
  console.log();

  const discovery = await readFile(discoveryPath, 'utf-8');
  const runner = getAgentRunner(projectRoot);

  // Determine what to run
  const runMarket = options.market || options.full || (!options.market && !options.competitive);
  const runCompetitive = options.competitive || options.full || (!options.market && !options.competitive);

  try {
    // Market Research
    if (runMarket) {
      await runMarketResearch(projectRoot, runner, discovery);
    }

    // Competitive Analysis
    if (runCompetitive) {
      await runCompetitiveAnalysis(projectRoot, runner, discovery);
    }

    // Synthesis
    if (runMarket && runCompetitive) {
      await runSynthesis(projectRoot, runner);
    }

    console.log();
    console.log(chalk.green('✅ Analysis complete!'));
    console.log();
    console.log(chalk.bold('Generated files:'));
    console.log(chalk.gray('   .harness/research/market-research.yaml'));
    console.log(chalk.gray('   .harness/research/competitive-analysis.yaml'));
    console.log(chalk.gray('   .harness/research/synthesis.yaml'));
    console.log();
    console.log(chalk.bold('Next steps:'));
    console.log(chalk.cyan('   Run'), chalk.white('harness 04-prototype'), chalk.cyan('to create UI prototypes'));
    console.log();

  } catch (error) {
    console.error(chalk.red('Analysis failed:'), error);
  }
}

async function runMarketResearch(
  projectRoot: string,
  runner: ReturnType<typeof getAgentRunner>,
  discovery: string
): Promise<void> {
  const spinner = ora('Conducting market research...').start();

  // Extract vision/problem from discovery for context
  const visionMatch = discovery.match(/vision:\s*\|?\s*\n?\s*(.+)/);
  const problemMatch = discovery.match(/problem:\s*\|?\s*\n?\s*(.+)/);

  const productDescription = [
    visionMatch?.[1] || '',
    problemMatch?.[1] || '',
  ].filter(Boolean).join('. ');

  const prompt = `${PROMPT_TEMPLATES.research_market(productDescription || 'the product')}

Based on this discovery data:
\`\`\`yaml
${discovery}
\`\`\`

Provide your findings in YAML format with the following structure:
\`\`\`yaml
market_research:
  category: "..."
  market_size: "..."
  growth_rate: "..."
  trends:
    - "..."
  target_demographics:
    - "..."
  opportunities:
    - "..."
  risks:
    - "..."
  sources:
    - "..."
\`\`\``;

  try {
    const result = await runner.runPrint('research', prompt, { projectRoot });

    spinner.stop();

    if (result.success) {
      // Extract YAML from response
      const yamlMatch = result.output.match(/```yaml\n([\s\S]*?)\n```/);

      if (yamlMatch) {
        const researchDir = join(projectRoot, RESEARCH_DIR);
        await mkdir(researchDir, { recursive: true });
        await writeFile(
          join(researchDir, 'market-research.yaml'),
          yamlMatch[1],
          'utf-8'
        );
        console.log(chalk.green('✓'), 'Market research complete');

        // Show summary
        const summaryLines = yamlMatch[1].split('\n').slice(0, 5);
        for (const line of summaryLines) {
          console.log(chalk.gray('  ' + line));
        }
      } else {
        // Save raw output if no YAML found
        const researchDir = join(projectRoot, RESEARCH_DIR);
        await mkdir(researchDir, { recursive: true });
        await writeFile(
          join(researchDir, 'market-research.md'),
          result.output,
          'utf-8'
        );
        console.log(chalk.yellow('⚠️'), 'Saved raw market research (no structured YAML)');
      }
    } else {
      console.log(chalk.red('✗'), 'Market research failed');
      console.log(chalk.gray('  ' + result.error));
    }
  } catch (error) {
    spinner.fail('Market research failed');
    throw error;
  }
}

async function runCompetitiveAnalysis(
  projectRoot: string,
  runner: ReturnType<typeof getAgentRunner>,
  discovery: string
): Promise<void> {
  const spinner = ora('Conducting competitive analysis...').start();

  // Extract existing solutions from discovery
  const existingMatch = discovery.match(/existingSolutions:\s*\|?\s*\n?\s*(.+)/);
  const existingSolutions = existingMatch?.[1] || '';

  const knownCompetitors = existingSolutions
    .split(/,|;|\n/)
    .map(s => s.trim())
    .filter(Boolean);

  const prompt = `${PROMPT_TEMPLATES.research_competitive('the product', knownCompetitors.length > 0 ? knownCompetitors : undefined)}

Based on this discovery data:
\`\`\`yaml
${discovery}
\`\`\`

Provide your findings in YAML format with the following structure:
\`\`\`yaml
competitive_analysis:
  competitors:
    - name: "..."
      website: "..."
      description: "..."
      target_audience: "..."
      pricing: "..."
      features:
        - "..."
      strengths:
        - "..."
      weaknesses:
        - "..."

  market_positioning:
    gaps:
      - "..."
    differentiators:
      - "..."
    competitive_advantages:
      - "..."

  recommendations:
    - "..."
\`\`\``;

  try {
    const result = await runner.runPrint('research', prompt, { projectRoot });

    spinner.stop();

    if (result.success) {
      const yamlMatch = result.output.match(/```yaml\n([\s\S]*?)\n```/);

      if (yamlMatch) {
        const researchDir = join(projectRoot, RESEARCH_DIR);
        await mkdir(researchDir, { recursive: true });
        await writeFile(
          join(researchDir, 'competitive-analysis.yaml'),
          yamlMatch[1],
          'utf-8'
        );
        console.log(chalk.green('✓'), 'Competitive analysis complete');

        // Count competitors
        const competitorCount = (yamlMatch[1].match(/- name:/g) || []).length;
        console.log(chalk.gray(`  Analyzed ${competitorCount} competitors`));
      } else {
        const researchDir = join(projectRoot, RESEARCH_DIR);
        await mkdir(researchDir, { recursive: true });
        await writeFile(
          join(researchDir, 'competitive-analysis.md'),
          result.output,
          'utf-8'
        );
        console.log(chalk.yellow('⚠️'), 'Saved raw competitive analysis');
      }
    } else {
      console.log(chalk.red('✗'), 'Competitive analysis failed');
      console.log(chalk.gray('  ' + result.error));
    }
  } catch (error) {
    spinner.fail('Competitive analysis failed');
    throw error;
  }
}

async function runSynthesis(
  projectRoot: string,
  runner: ReturnType<typeof getAgentRunner>
): Promise<void> {
  const spinner = ora('Synthesizing findings...').start();

  // Load all research data
  const researchDir = join(projectRoot, RESEARCH_DIR);
  const files = ['discovery.yaml', 'market-research.yaml', 'competitive-analysis.yaml'];

  let context = '';
  for (const file of files) {
    const filePath = join(researchDir, file);
    if (existsSync(filePath)) {
      const content = await readFile(filePath, 'utf-8');
      context += `\n## ${file}\n\`\`\`yaml\n${content}\n\`\`\`\n`;
    }
  }

  const prompt = `Synthesize the following research data into actionable insights:

${context}

Provide a synthesis in YAML format:
\`\`\`yaml
synthesis:
  core_value_proposition: "..."

  key_insights:
    - "..."

  user_personas:
    - name: "..."
      description: "..."
      needs:
        - "..."
      pain_points:
        - "..."

  feature_priorities:
    must_have:
      - "..."
    should_have:
      - "..."
    nice_to_have:
      - "..."

  technical_recommendations:
    - "..."

  risks_and_mitigations:
    - risk: "..."
      mitigation: "..."

  success_metrics:
    - "..."
\`\`\``;

  try {
    const result = await runner.runPrint('synthesis', prompt, { projectRoot });

    spinner.stop();

    if (result.success) {
      const yamlMatch = result.output.match(/```yaml\n([\s\S]*?)\n```/);

      if (yamlMatch) {
        await writeFile(
          join(researchDir, 'synthesis.yaml'),
          yamlMatch[1],
          'utf-8'
        );
        console.log(chalk.green('✓'), 'Synthesis complete');

        // Show value proposition
        const vpMatch = yamlMatch[1].match(/core_value_proposition:\s*"?([^"\n]+)"?/);
        if (vpMatch) {
          console.log(chalk.gray('  Value prop: ' + vpMatch[1]));
        }
      } else {
        await writeFile(
          join(researchDir, 'synthesis.md'),
          result.output,
          'utf-8'
        );
        console.log(chalk.yellow('⚠️'), 'Saved raw synthesis');
      }
    } else {
      console.log(chalk.red('✗'), 'Synthesis failed');
    }
  } catch (error) {
    spinner.fail('Synthesis failed');
    throw error;
  }
}
