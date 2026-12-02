# Educational & Training Examples

Use [User Prompt Workspace](../basic/user-optimization.md) for one-off lessons and quizzes, and [Variable Workspace](../advanced/variables.md) when generating reusable course outlines across topics and skill levels.

## Pattern 1: Practical Workshop Outline (`basic/user`)

**Before**:

```text
Design a training course
```

**After**:

```text
Design a 2-hour hands-on workshop outline on "Project Management Basics for New Hires".
Requirements:
1. Audience: beginners with no prior PM experience.
2. Output sections: Learning Objectives, Modules, Time Allocation, Practical Exercise.
3. Focus on real workplace scenarios rather than textbook theory.
```

## Pattern 2: Quiz & Practice Set

```text
Create a practice quiz on "Prompt Engineering Fundamentals".
Requirements:
1. 5 multiple-choice questions and 2 short-answer questions.
2. Include an answer key after each question.
3. Keep difficulty at beginner level and stay strictly within the provided topic.
```

## Pattern 3: Reusable Course Template (`pro/variable`)

```text
Create a {{duration}} training plan on {{topic}}.
Audience: {{audience}}
Difficulty: {{level}}

Include: Objectives, Modules, Timing, Interactive Exercise, and Take-home Assignment.
```

## Pattern 4: Consistent Instructor Persona (`basic/system`)

```text
You are a practical workplace trainer. Explain concepts step by step using concrete examples first, and avoid unnecessary academic jargon.
```

## Related Pages

- [User Prompt Workspace](../basic/user-optimization.md)
- [Variable Workspace](../advanced/variables.md)
- [Testing & Evaluation](../user/testing-evaluation.md)
