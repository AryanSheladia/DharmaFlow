import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { mockQuizzes } from "@/data/mockData";

type Question = {
  question: string;
  options: string[];
  correctAnswer: string;
};

export default function Quiz() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const quiz = useMemo(() => mockQuizzes.find((q) => q.id === id), [id]);

  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [submitted, setSubmitted] = useState(false);

  if (!quiz) {
    // fallback: just show first quiz if ID doesn’t match
    return (
      <div className="max-w-3xl mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold mb-6">Sample Quiz</h1>
        <p className="text-muted-foreground mb-4">
          This is a demo placeholder. Try accessing from Dashboard.
        </p>
        <button
          onClick={() => navigate("/dashboard")}
          className="px-4 py-2 bg-amber-500 text-white rounded-md hover:bg-amber-600"
        >
          Back to Dashboard
        </button>
      </div>
    );
  }

  const score = useMemo(() => {
    if (!submitted) return 0;
    let s = 0;
    quiz.questions.forEach((q: Question, i: number) => {
      if (answers[i] === q.correctAnswer) s++;
    });
    return s;
  }, [submitted, answers, quiz]);

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold mb-6">{quiz.title}</h1>

      {quiz.questions.map((q, i) => (
        <div key={i} className="mb-6 bg-white border rounded-lg p-5">
          <p className="font-medium mb-3">
            {i + 1}. {q.question}
          </p>
          <div className="grid gap-2">
            {q.options.map((opt) => {
              const isPicked = answers[i] === opt;
              const correct = submitted && q.correctAnswer === opt;
              const wrong = submitted && isPicked && opt !== q.correctAnswer;
              return (
                <button
                  key={opt}
                  onClick={() => setAnswers((prev) => ({ ...prev, [i]: opt }))}
                  disabled={submitted}
                  className={[
                    "text-left p-3 border rounded-md transition-colors",
                    isPicked && !submitted ? "border-amber-500 bg-amber-50" : "",
                    correct ? "border-green-500 bg-green-50" : "",
                    wrong ? "border-red-500 bg-red-50" : "",
                    !isPicked && !submitted ? "hover:bg-amber-50" : "",
                  ].join(" ")}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        </div>
      ))}

      <div className="mt-6 flex gap-3">
        {!submitted ? (
          <button
            onClick={() => setSubmitted(true)}
            className="px-5 py-2 bg-amber-500 text-white rounded-md hover:bg-amber-600"
          >
            Submit
          </button>
        ) : (
          <>
            <p className="font-semibold">
              Score: {score} / {quiz.questions.length}
            </p>
            <button
              onClick={() => navigate("/dashboard")}
              className="px-5 py-2 bg-amber-500 text-white rounded-md hover:bg-amber-600"
            >
              Back to Dashboard
            </button>
          </>
        )}
      </div>
    </div>
  );
}
