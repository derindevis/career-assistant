# Large language model (LLM) fundamentals

## How LLMs work

A large language model predicts the next token given previous tokens. Modern LLMs use the transformer architecture, which uses attention to weigh the relevance of earlier tokens in the input. Text is split into tokens, and the context window is the maximum number of tokens the model can consider at once.

## Prompting and settings

Clear prompts state the task, constraints, and required output format. Temperature controls randomness: low values give more deterministic answers. Prompts should include relevant context and say explicitly when the model should admit uncertainty.

## Adaptation and hallucination

Prompt engineering guides behaviour without changing weights. Fine-tuning updates a model on domain examples, while RAG supplies external knowledge at query time. LLMs can hallucinate plausible but false statements, so answers should be grounded, validated, and kept within bounded output length.
