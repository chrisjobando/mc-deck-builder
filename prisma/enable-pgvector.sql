-- Required before the first db push because document_chunks retains its vector(768) column.
CREATE EXTENSION IF NOT EXISTS vector;
