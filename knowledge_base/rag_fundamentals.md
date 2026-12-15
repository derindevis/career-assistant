# Retrieval-augmented generation (RAG)

## What RAG is

RAG combines information retrieval with a large language model. Instead of relying only on what the model memorized during training, the system retrieves relevant passages from a knowledge base and includes them in the prompt before generating an answer.

## How it works

1. Split documents into small chunks.
2. Convert each chunk into an embedding vector with an embedding model.
3. Store vectors in a vector database such as ChromaDB.
4. At query time, embed the question and retrieve the closest chunks.
5. Pass the question and retrieved context to the LLM, asking it to answer only from that context.

## Benefits and limits

RAG reduces hallucination and supports private or frequently updated sources without retraining the model. It still depends on retrieval quality: if the right chunk is not found, the answer may be weak. Answers should cite the retrieved sources.
