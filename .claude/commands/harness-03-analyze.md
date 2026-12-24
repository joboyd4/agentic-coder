# Market & Competitive Analysis

Conduct market research and competitive analysis based on the discovery data.

## Context
- Read `.harness/research/discovery.yaml` (REQUIRED)
- Read `.harness/state.yaml` to verify current phase

## Purpose
Generate comprehensive analysis:
- **Market Research:** Size, trends, demographics, opportunities, risks
- **Competitive Analysis:** Competitors, features, strengths, weaknesses
- **Synthesis:** Actionable insights, user personas, feature priorities

## Prerequisites
- Discovery must be complete (`.harness/research/discovery.yaml` exists)
- If not, instruct user to run `/harness-02-discover` first

## Instructions

1. **Load discovery context**
   Read the vision, problem, target users, and existing solutions from discovery.yaml

2. **Conduct Market Research**
   Research and document:
   - Market category classification
   - Estimated market size and growth
   - Key trends
   - Target demographics
   - Opportunities and risks

   Save to `.harness/research/market-research.yaml`:
   ```yaml
   market_research:
     category: "Category name"
     market_size: "Estimated size"
     growth_rate: "Growth percentage"
     trends:
       - Trend 1
       - Trend 2
     target_demographics:
       - Demographic 1
     opportunities:
       - Opportunity 1
     risks:
       - Risk 1
     sources:
       - Source 1
   ```

3. **Conduct Competitive Analysis**
   Research competitors and document:
   - Competitor profiles
   - Feature comparison
   - Strengths and weaknesses
   - Market gaps and differentiators

   Save to `.harness/research/competitive-analysis.yaml`:
   ```yaml
   competitive_analysis:
     competitors:
       - name: "Competitor name"
         website: "URL"
         description: "Brief description"
         target_audience: "Who they serve"
         pricing: "Pricing model"
         features:
           - Feature 1
         strengths:
           - Strength 1
         weaknesses:
           - Weakness 1
     market_positioning:
       gaps:
         - Gap 1
       differentiators:
         - Differentiator 1
       competitive_advantages:
         - Advantage 1
     recommendations:
       - Recommendation 1
   ```

4. **Synthesize Findings**
   Combine all data into actionable insights:

   Save to `.harness/research/synthesis.yaml`:
   ```yaml
   synthesis:
     core_value_proposition: "One sentence value prop"
     key_insights:
       - Insight 1
     user_personas:
       - name: "Persona name"
         description: "Description"
         needs:
           - Need 1
         pain_points:
           - Pain point 1
     feature_priorities:
       must_have:
         - Feature 1
       should_have:
         - Feature 1
       nice_to_have:
         - Feature 1
     technical_recommendations:
       - Recommendation 1
     risks_and_mitigations:
       - risk: "Risk description"
         mitigation: "Mitigation strategy"
     success_metrics:
       - Metric 1
   ```

## Outputs
- `.harness/research/market-research.yaml`
- `.harness/research/competitive-analysis.yaml`
- `.harness/research/synthesis.yaml`

## State Update
Update `.harness/state.yaml`:
```yaml
currentPhase: analyze
```

## Next Step
Run `/harness-04-prototype` to create UI prototypes based on the analysis.
