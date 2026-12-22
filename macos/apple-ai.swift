import Foundation
import FoundationModels

@main
struct AppleAIHelper {
    static func main() async {
        let inputData = FileHandle.standardInput.readDataToEndOfFile()
        guard let prompt = String(data: inputData, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines),
              !prompt.isEmpty else {
            fputs("Empty prompt\n", stderr)
            exit(1)
        }

        let model = SystemLanguageModel.default
        guard case .available = model.availability else {
            fputs("Apple Intelligence is not available on this Mac (\(model.availability)).\n", stderr)
            exit(2)
        }

        do {
            let session = LanguageModelSession()
            let response = try await session.respond(to: prompt)
            print(response.content)
        } catch {
            fputs("Apple Intelligence error: \(error.localizedDescription)\n", stderr)
            exit(3)
        }
    }
}
