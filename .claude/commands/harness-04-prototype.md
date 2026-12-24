# Prototyping

Generate HTML prototypes for key screens based on discovery and analysis data.

## Context
- Read `.harness/research/synthesis.yaml` (preferred) or `.harness/research/discovery.yaml`
- Check if `design-system/tokens/` exists

## Purpose
Create interactive HTML prototypes that demonstrate:
- Core user flows
- Key screen layouts
- UI/UX patterns
- Design system foundations

## Prerequisites
- Discovery or synthesis data should exist
- If neither exists, instruct user to run `/harness-02-discover` first

## Instructions

1. **Initialize design system (if needed)**
   If `design-system/tokens/` doesn't exist, create:

   `design-system/tokens/tokens.json`:
   ```json
   {
     "colors": {
       "primary": {
         "50": "#eff6ff",
         "500": "#3b82f6",
         "900": "#1e3a8a"
       },
       "gray": {
         "50": "#f9fafb",
         "500": "#6b7280",
         "900": "#111827"
       },
       "success": "#10b981",
       "warning": "#f59e0b",
       "error": "#ef4444"
     },
     "typography": {
       "fontFamily": {
         "sans": "Inter, system-ui, sans-serif",
         "mono": "JetBrains Mono, monospace"
       },
       "fontSize": {
         "sm": "0.875rem",
         "base": "1rem",
         "lg": "1.125rem",
         "xl": "1.25rem",
         "2xl": "1.5rem"
       }
     },
     "spacing": {
       "1": "0.25rem",
       "2": "0.5rem",
       "4": "1rem",
       "6": "1.5rem",
       "8": "2rem"
     },
     "borderRadius": {
       "sm": "0.25rem",
       "md": "0.375rem",
       "lg": "0.5rem",
       "full": "9999px"
     }
   }
   ```

   `design-system/tokens/tokens.css`:
   ```css
   :root {
     --color-primary-50: #eff6ff;
     --color-primary-500: #3b82f6;
     --color-primary-900: #1e3a8a;
     --color-gray-50: #f9fafb;
     --color-gray-500: #6b7280;
     --color-gray-900: #111827;
     --color-success: #10b981;
     --color-warning: #f59e0b;
     --color-error: #ef4444;
     --font-sans: Inter, system-ui, sans-serif;
     --font-mono: JetBrains Mono, monospace;
     --spacing-1: 0.25rem;
     --spacing-2: 0.5rem;
     --spacing-4: 1rem;
     --spacing-6: 1.5rem;
     --spacing-8: 2rem;
     --radius-sm: 0.25rem;
     --radius-md: 0.375rem;
     --radius-lg: 0.5rem;
   }
   ```

2. **Determine screens to prototype**
   Based on feature priorities and user flows, identify 3-5 key screens.

3. **Create each prototype**
   For each screen, create `prototypes/screens/[screen-name].html`:
   - Single HTML file with inline CSS
   - Use CSS custom properties from design system
   - Modern, clean design
   - Responsive (mobile-friendly)
   - Semantic HTML elements
   - Realistic placeholder content
   - Basic vanilla JS interactivity where appropriate

   Template structure:
   ```html
   <!DOCTYPE html>
   <html lang="en">
   <head>
     <meta charset="UTF-8">
     <meta name="viewport" content="width=device-width, initial-scale=1.0">
     <title>[Screen Name]</title>
     <style>
       /* Include design system tokens */
       :root { /* tokens */ }
       /* Screen-specific styles */
     </style>
   </head>
   <body>
     <!-- Screen content -->
     <script>
       // Basic interactivity
     </script>
   </body>
   </html>
   ```

4. **Document what was created**
   List all prototype files and describe what each demonstrates.

## Outputs
- `design-system/tokens/tokens.json`
- `design-system/tokens/tokens.css`
- `prototypes/screens/[screen-name].html` for each screen

## State Update
Update `.harness/state.yaml`:
```yaml
currentPhase: prototype
```

## Next Step
- Preview prototypes by opening HTML files in a browser
- Run `/harness-05-plan` to generate detailed requirements from the prototypes
