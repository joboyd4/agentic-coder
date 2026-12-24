// ============================================================================
// Plan Command - Generate requirements from prototypes and discovery
// ============================================================================

import chalk from 'chalk';
import ora from 'ora';
import { readFile, readdir, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';
import {
  findProjectRoot,
  updateCurrentPhase,
  getAgentRunner,
  saveRequirement,
  createRequirement,
  generateRequirementId,
  listRequirements,
} from '@harness/core';
import type { RequirementPriority, RequirementType } from '@harness/types';

interface PlanOptions {
  regenerate?: boolean;
}

export async function planCommand(options: PlanOptions): Promise<void> {
  const projectRoot = findProjectRoot();

  if (!projectRoot) {
    console.log(chalk.red('Error: Not in a harness project.'));
    console.log(chalk.gray('Run'), chalk.white('harness init'), chalk.gray('to initialize.'));
    return;
  }

  // Check for existing requirements
  const existingReqs = await listRequirements(projectRoot);
  if (existingReqs.length > 0 && !options.regenerate) {
    console.log(chalk.yellow(`⚠️  ${existingReqs.length} requirements already exist.`));
    console.log(chalk.gray('   Use --regenerate to recreate requirements.'));
    console.log();
    console.log(chalk.gray('Current requirements:'));
    for (const req of existingReqs.slice(0, 10)) {
      const statusColor = req.status === 'done' ? chalk.green :
                          req.status === 'in_progress' ? chalk.blue :
                          req.status === 'failed' ? chalk.red : chalk.gray;
      console.log(chalk.gray(`   ${req.id}:`), req.title, statusColor(`[${req.status}]`));
    }
    if (existingReqs.length > 10) {
      console.log(chalk.gray(`   ... and ${existingReqs.length - 10} more`));
    }
    return;
  }

  // Update phase
  await updateCurrentPhase(projectRoot, 'plan');

  console.log();
  console.log(chalk.bold('📋 Requirements Planning'));
  console.log();

  // Gather context
  const context = await gatherContext(projectRoot);

  if (!context.hasDiscovery && !context.hasPrototypes) {
    console.log(chalk.yellow('⚠️  No discovery data or prototypes found.'));
    console.log(chalk.gray('   Run'), chalk.white('harness 02-discover'), chalk.gray('or'), chalk.white('harness 04-prototype'), chalk.gray('first.'));
    return;
  }

  const spinner = ora('Generating requirements...').start();

  const runner = getAgentRunner(projectRoot);

  const prompt = `Based on the following project context, generate detailed requirements:

${context.text}

For each requirement, provide:
1. A clear, actionable title
2. Detailed description
3. 3-5 specific, testable acceptance criteria
4. Priority (critical, high, medium, low)
5. Type (feature, enhancement, bug, security)
6. Suggested wave number (group related requirements)
7. Any dependencies on other requirements

Output requirements in YAML format:
\`\`\`yaml
requirements:
  - id: REQ-001
    title: "..."
    description: |
      ...
    type: feature
    priority: high
    wave: 1
    acceptance_criteria:
      - id: AC-1
        description: "..."
        verification_type: ui
      - id: AC-2
        description: "..."
        verification_type: e2e
    dependencies: []
    implementation_notes: |
      ...
\`\`\`

Generate 10-20 requirements that cover:
1. Core functionality (wave 1)
2. Essential features (wave 2)
3. Nice-to-have features (wave 3)
4. Polish and optimization (wave 4)`;

  try {
    const result = await runner.runPrint('requirements', prompt, { projectRoot });

    spinner.stop();

    if (result.success) {
      // Parse and save requirements
      const yamlMatch = result.output.match(/```yaml\n([\s\S]*?)\n```/);

      if (yamlMatch) {
        const requirements = parseRequirements(yamlMatch[1]);
        let saved = 0;

        for (const reqData of requirements) {
          const req = createRequirement(
            reqData.id || generateRequirementId(),
            reqData.title,
            {
              description: reqData.description,
              type: reqData.type as RequirementType,
              priority: reqData.priority as RequirementPriority,
              wave: reqData.wave,
              acceptanceCriteria: reqData.acceptance_criteria?.map((ac: any) => ({
                id: ac.id,
                description: ac.description,
                verificationType: ac.verification_type || 'manual',
                verification: {},
                status: 'pending' as const,
              })) || [],
              dependencies: reqData.dependencies || [],
              implementationNotes: reqData.implementation_notes,
            }
          );

          await saveRequirement(projectRoot, req);
          saved++;
        }

        console.log(chalk.green('✓'), `Generated ${saved} requirements`);

        // Show summary by wave
        const byWave = new Map<number, number>();
        for (const req of requirements) {
          const wave = req.wave || 0;
          byWave.set(wave, (byWave.get(wave) || 0) + 1);
        }

        console.log();
        console.log(chalk.gray('Requirements by wave:'));
        for (const [wave, count] of Array.from(byWave.entries()).sort((a, b) => a[0] - b[0])) {
          console.log(chalk.gray(`   Wave ${wave}: ${count} requirements`));
        }

        // Show by priority
        const byPriority = new Map<string, number>();
        for (const req of requirements) {
          const priority = req.priority || 'medium';
          byPriority.set(priority, (byPriority.get(priority) || 0) + 1);
        }

        console.log();
        console.log(chalk.gray('Requirements by priority:'));
        for (const priority of ['critical', 'high', 'medium', 'low']) {
          const count = byPriority.get(priority) || 0;
          if (count > 0) {
            const color = priority === 'critical' ? chalk.red :
                          priority === 'high' ? chalk.yellow :
                          priority === 'medium' ? chalk.blue : chalk.gray;
            console.log(color(`   ${priority}: ${count}`));
          }
        }
      } else {
        console.log(chalk.yellow('⚠️'), 'No YAML requirements block found in response');
        console.log(chalk.gray('Raw output saved to .harness/research/requirements-draft.md'));

        await mkdir(join(projectRoot, '.harness/research'), { recursive: true });
        const { writeFile } = await import('fs/promises');
        await writeFile(
          join(projectRoot, '.harness/research/requirements-draft.md'),
          result.output,
          'utf-8'
        );
      }

      console.log();
      console.log(chalk.bold('Next steps:'));
      console.log(chalk.cyan('   Run'), chalk.white('harness status --detailed'), chalk.cyan('to see all requirements'));
      console.log(chalk.cyan('   Run'), chalk.white('harness 06-stack'), chalk.cyan('for tech stack recommendations'));
    } else {
      console.log(chalk.red('✗'), 'Requirements generation failed');
      console.log(chalk.gray(result.error));
    }
  } catch (error) {
    spinner.fail('Requirements generation failed');
    throw error;
  }
}

interface Context {
  hasDiscovery: boolean;
  hasPrototypes: boolean;
  hasSynthesis: boolean;
  text: string;
}

async function gatherContext(projectRoot: string): Promise<Context> {
  const context: Context = {
    hasDiscovery: false,
    hasPrototypes: false,
    hasSynthesis: false,
    text: '',
  };

  // Load discovery/research data
  const researchDir = join(projectRoot, '.harness/research');
  const researchFiles = ['discovery.yaml', 'synthesis.yaml', 'market-research.yaml', 'competitive-analysis.yaml'];

  for (const file of researchFiles) {
    const path = join(researchDir, file);
    if (existsSync(path)) {
      const content = await readFile(path, 'utf-8');
      context.text += `\n## ${file}\n\`\`\`yaml\n${content}\n\`\`\`\n`;

      if (file === 'discovery.yaml') context.hasDiscovery = true;
      if (file === 'synthesis.yaml') context.hasSynthesis = true;
    }
  }

  // Load prototype information
  const prototypesDir = join(projectRoot, 'prototypes/screens');
  if (existsSync(prototypesDir)) {
    const files = await readdir(prototypesDir);
    const htmlFiles = files.filter(f => f.endsWith('.html'));

    if (htmlFiles.length > 0) {
      context.hasPrototypes = true;
      context.text += '\n## Prototypes\n';
      context.text += `Found ${htmlFiles.length} prototype screens:\n`;

      for (const file of htmlFiles) {
        const content = await readFile(join(prototypesDir, file), 'utf-8');

        // Extract title if present
        const titleMatch = content.match(/<title>([^<]+)<\/title>/i);
        const title = titleMatch ? titleMatch[1] : file.replace('.html', '');

        // Extract main sections/components
        const h1Match = content.match(/<h1[^>]*>([^<]+)<\/h1>/gi);
        const sections = h1Match ? h1Match.map(h => h.replace(/<[^>]+>/g, '')).join(', ') : '';

        context.text += `- ${title}${sections ? `: ${sections}` : ''}\n`;
      }
    }
  }

  return context;
}

function parseRequirements(yaml: string): any[] {
  const requirements: any[] = [];

  // Simple YAML parsing for requirements array
  const lines = yaml.split('\n');
  let currentReq: any = null;
  let currentField = '';
  let currentAC: any = null;
  let inList = false;
  let inMultiline = false;
  let multilineIndent = 0;

  for (const line of lines) {
    const trimmed = line.trim();

    // Start of new requirement
    if (line.match(/^\s*-\s+id:/)) {
      if (currentReq) {
        requirements.push(currentReq);
      }
      currentReq = { acceptance_criteria: [], dependencies: [] };
      const idMatch = line.match(/id:\s*(.+)/);
      if (idMatch) currentReq.id = idMatch[1].trim();
      continue;
    }

    if (!currentReq) continue;

    // Handle acceptance criteria
    if (line.match(/^\s+-\s+id:\s*AC-/)) {
      if (currentAC) {
        currentReq.acceptance_criteria.push(currentAC);
      }
      currentAC = {};
      const acIdMatch = line.match(/id:\s*(.+)/);
      if (acIdMatch) currentAC.id = acIdMatch[1].trim();
      continue;
    }

    if (currentAC) {
      const descMatch = line.match(/^\s+description:\s*"?([^"]+)"?/);
      if (descMatch) {
        currentAC.description = descMatch[1].trim();
        continue;
      }

      const verifyMatch = line.match(/^\s+verification_type:\s*(.+)/);
      if (verifyMatch) {
        currentAC.verification_type = verifyMatch[1].trim();
        continue;
      }
    }

    // Handle simple fields
    const fieldMatch = line.match(/^\s+(\w+):\s*(.+)/);
    if (fieldMatch) {
      const [, field, value] = fieldMatch;

      // Check if this is the start of a multiline or list
      if (value.trim() === '|') {
        currentField = field;
        inMultiline = true;
        multilineIndent = line.indexOf(field);
        currentReq[field] = '';
        continue;
      }

      if (value.trim() === '' || value.trim() === '[]') {
        currentField = field;
        inList = true;
        if (!currentReq[field]) currentReq[field] = [];
        continue;
      }

      // End any pending AC
      if (currentAC && !line.match(/^\s+description:|verification_type:/)) {
        currentReq.acceptance_criteria.push(currentAC);
        currentAC = null;
      }

      // Simple value
      currentReq[field] = value.replace(/^["']|["']$/g, '').trim();
      inMultiline = false;
      inList = false;
    }

    // Handle multiline content
    if (inMultiline && line.startsWith(' '.repeat(multilineIndent + 2))) {
      currentReq[currentField] += (currentReq[currentField] ? '\n' : '') + trimmed;
    }

    // Handle list items
    if (inList && line.match(/^\s+-\s+/)) {
      const item = line.replace(/^\s+-\s+/, '').replace(/^["']|["']$/g, '').trim();
      if (!Array.isArray(currentReq[currentField])) {
        currentReq[currentField] = [];
      }
      currentReq[currentField].push(item);
    }
  }

  // Don't forget the last items
  if (currentAC) {
    currentReq.acceptance_criteria.push(currentAC);
  }
  if (currentReq) {
    requirements.push(currentReq);
  }

  return requirements;
}
