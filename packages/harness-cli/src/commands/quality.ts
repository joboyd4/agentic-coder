// ============================================================================
// Quality Command - Testing and security phase
// ============================================================================

import chalk from 'chalk';
import ora from 'ora';
import { readFile, writeFile, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';
import {
  findProjectRoot,
  updateCurrentPhase,
  getAgentRunner,
  listRequirements,
} from '@harness/core';

interface QualityOptions {
  tests?: boolean;
  security?: boolean;
  coverage?: boolean;
  fix?: boolean;
}

export async function qualityCommand(options: QualityOptions): Promise<void> {
  const projectRoot = findProjectRoot();

  if (!projectRoot) {
    console.log(chalk.red('Error: Not in a harness project.'));
    console.log(chalk.gray('Run'), chalk.white('harness init'), chalk.gray('to initialize.'));
    return;
  }

  // Update phase
  await updateCurrentPhase(projectRoot, 'quality');

  console.log();
  console.log(chalk.bold('🔒 Quality & Security'));
  console.log();

  const runAll = !options.tests && !options.security && !options.coverage;

  // Run test coverage
  if (options.coverage || runAll) {
    await runCoverageAnalysis(projectRoot, options.fix);
  }

  // Run tests
  if (options.tests || runAll) {
    await runTests(projectRoot);
  }

  // Run security analysis
  if (options.security || runAll) {
    await runSecurityAnalysis(projectRoot, options.fix);
  }

  console.log();
  console.log(chalk.bold('Quality Summary:'));
  console.log(chalk.gray('   See .harness/quality/ for detailed reports'));
  console.log();
}

async function runCoverageAnalysis(projectRoot: string, autoFix: boolean = false): Promise<void> {
  const spinner = ora('Analyzing test coverage...').start();

  const runner = getAgentRunner(projectRoot);

  const prompt = `Analyze the test coverage of this codebase.

1. Identify files and functions that lack test coverage
2. Prioritize by importance (critical paths, complex logic)
3. ${autoFix ? 'Generate tests for uncovered code' : 'Recommend tests to add'}

Provide analysis in YAML format:
\`\`\`yaml
coverage_analysis:
  overall_estimate: "X%"

  uncovered_critical:
    - file: "..."
      function: "..."
      reason: "..."
      ${autoFix ? 'test_added: true|false' : 'recommended_test: "..."'}

  uncovered_important:
    - file: "..."
      function: "..."
      reason: "..."

  well_covered:
    - "..."

  recommendations:
    - "..."
\`\`\``;

  try {
    const result = await runner.runPrint('quality', prompt, { projectRoot });

    spinner.stop();

    if (result.success) {
      const yamlMatch = result.output.match(/```yaml\n([\s\S]*?)\n```/);

      await mkdir(join(projectRoot, '.harness/quality'), { recursive: true });

      if (yamlMatch) {
        await writeFile(
          join(projectRoot, '.harness/quality/coverage-analysis.yaml'),
          yamlMatch[1],
          'utf-8'
        );

        // Extract summary
        const overallMatch = yamlMatch[1].match(/overall_estimate:\s*"?([^"\n]+)"?/);
        const criticalCount = (yamlMatch[1].match(/uncovered_critical:/g) || []).length;

        console.log(chalk.green('✓'), 'Coverage analysis complete');
        if (overallMatch) {
          console.log(chalk.gray(`   Estimated coverage: ${overallMatch[1]}`));
        }
        if (criticalCount > 0) {
          console.log(chalk.yellow(`   ${criticalCount} critical gaps identified`));
        }
      } else {
        await writeFile(
          join(projectRoot, '.harness/quality/coverage-analysis.md'),
          result.output,
          'utf-8'
        );
        console.log(chalk.green('✓'), 'Coverage analysis saved');
      }
    } else {
      console.log(chalk.red('✗'), 'Coverage analysis failed');
      console.log(chalk.gray(`   ${result.error}`));
    }
  } catch (error) {
    spinner.fail('Coverage analysis failed');
    console.error(chalk.gray((error as Error).message));
  }

  console.log();
}

async function runTests(projectRoot: string): Promise<void> {
  const spinner = ora('Running tests...').start();

  const runner = getAgentRunner(projectRoot);

  const prompt = `Run the test suite for this project.

1. Identify the test framework and configuration
2. Run all tests
3. Report results with any failures
4. Suggest fixes for failing tests

Provide results in YAML format:
\`\`\`yaml
test_results:
  framework: "..."
  total: X
  passed: X
  failed: X
  skipped: X

  failures:
    - test: "..."
      file: "..."
      error: "..."
      suggested_fix: "..."

  slow_tests:
    - test: "..."
      duration: "..."

  recommendations:
    - "..."
\`\`\``;

  try {
    const result = await runner.runPrint('quality', prompt, { projectRoot });

    spinner.stop();

    if (result.success) {
      const yamlMatch = result.output.match(/```yaml\n([\s\S]*?)\n```/);

      await mkdir(join(projectRoot, '.harness/quality'), { recursive: true });

      if (yamlMatch) {
        await writeFile(
          join(projectRoot, '.harness/quality/test-results.yaml'),
          yamlMatch[1],
          'utf-8'
        );

        // Extract summary
        const passedMatch = yamlMatch[1].match(/passed:\s*(\d+)/);
        const failedMatch = yamlMatch[1].match(/failed:\s*(\d+)/);
        const passed = passedMatch ? parseInt(passedMatch[1], 10) : 0;
        const failed = failedMatch ? parseInt(failedMatch[1], 10) : 0;

        if (failed === 0) {
          console.log(chalk.green('✓'), `All ${passed} tests passing`);
        } else {
          console.log(chalk.yellow('⚠️'), `${passed} passed, ${failed} failed`);
        }
      } else {
        await writeFile(
          join(projectRoot, '.harness/quality/test-results.md'),
          result.output,
          'utf-8'
        );
        console.log(chalk.green('✓'), 'Test results saved');
      }
    } else {
      console.log(chalk.red('✗'), 'Test run failed');
      console.log(chalk.gray(`   ${result.error}`));
    }
  } catch (error) {
    spinner.fail('Test run failed');
    console.error(chalk.gray((error as Error).message));
  }

  console.log();
}

async function runSecurityAnalysis(projectRoot: string, autoFix: boolean = false): Promise<void> {
  const spinner = ora('Running security analysis...').start();

  const runner = getAgentRunner(projectRoot);

  const prompt = `Perform a security analysis of this codebase.

Check for:
1. Hardcoded secrets or credentials
2. SQL injection vulnerabilities
3. XSS vulnerabilities
4. CSRF vulnerabilities
5. Insecure dependencies
6. Authentication/authorization issues
7. Input validation issues
8. Insecure data handling

${autoFix ? 'Fix any issues you find.' : 'Report issues with recommended fixes.'}

Provide analysis in YAML format:
\`\`\`yaml
security_analysis:
  overall_risk: "low" | "medium" | "high" | "critical"

  vulnerabilities:
    - id: "SEC-001"
      severity: "critical" | "high" | "medium" | "low"
      type: "..."
      location: "file:line"
      description: "..."
      ${autoFix ? 'fixed: true|false' : 'recommended_fix: "..."'}
      cwe: "CWE-XXX"

  dependency_issues:
    - package: "..."
      version: "..."
      vulnerability: "..."
      severity: "..."
      fix: "..."

  best_practices:
    missing:
      - "..."
    implemented:
      - "..."

  recommendations:
    - priority: "high" | "medium" | "low"
      action: "..."
\`\`\``;

  try {
    const result = await runner.runPrint('quality', prompt, { projectRoot });

    spinner.stop();

    if (result.success) {
      const yamlMatch = result.output.match(/```yaml\n([\s\S]*?)\n```/);

      await mkdir(join(projectRoot, '.harness/quality'), { recursive: true });

      if (yamlMatch) {
        await writeFile(
          join(projectRoot, '.harness/quality/security-analysis.yaml'),
          yamlMatch[1],
          'utf-8'
        );

        // Extract summary
        const riskMatch = yamlMatch[1].match(/overall_risk:\s*"?([^"\n]+)"?/);
        const vulnCount = (yamlMatch[1].match(/- id:/g) || []).length;

        const riskColor = riskMatch?.[1] === 'critical' ? chalk.red :
                          riskMatch?.[1] === 'high' ? chalk.yellow :
                          riskMatch?.[1] === 'medium' ? chalk.blue : chalk.green;

        console.log(chalk.green('✓'), 'Security analysis complete');
        if (riskMatch) {
          console.log(chalk.gray(`   Overall risk: `), riskColor(riskMatch[1]));
        }
        if (vulnCount > 0) {
          console.log(chalk.yellow(`   ${vulnCount} vulnerabilities found`));
        } else {
          console.log(chalk.green(`   No vulnerabilities found`));
        }
      } else {
        await writeFile(
          join(projectRoot, '.harness/quality/security-analysis.md'),
          result.output,
          'utf-8'
        );
        console.log(chalk.green('✓'), 'Security analysis saved');
      }
    } else {
      console.log(chalk.red('✗'), 'Security analysis failed');
      console.log(chalk.gray(`   ${result.error}`));
    }
  } catch (error) {
    spinner.fail('Security analysis failed');
    console.error(chalk.gray((error as Error).message));
  }
}
