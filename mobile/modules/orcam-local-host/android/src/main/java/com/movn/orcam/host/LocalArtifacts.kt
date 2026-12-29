package com.movn.orcam.host

import java.io.File

internal object LocalArtifacts {
  private val types = setOf("html", "htm", "md", "txt", "csv", "png", "jpg", "jpeg", "webp", "gif", "pdf")
  private val ignored = setOf("node_modules", "vendor", "AGENTS.md", "CLAUDE.md", "GEMINI.md")

  fun list(roots: List<File>): List<Map<String, String>> {
    val queue = ArrayDeque<Pair<File, Int>>()
    roots.distinct().filter { it.isDirectory && it.absoluteFile == it.canonicalFile }.forEach { queue.add(it to 0) }
    val files = mutableSetOf<File>()
    val visited = mutableSetOf<File>()
    var budget = 12000
    while (queue.isNotEmpty() && budget > 0) {
      val (dir, depth) = queue.removeFirst()
      if (!visited.add(dir)) continue
      for (file in dir.listFiles().orEmpty()) {
        if (--budget < 0) break
        if (file.name.startsWith(".") || file.name in ignored || file.canonicalFile != file) continue
        if (file.isDirectory && depth < 5) queue.add(file to depth + 1)
        if (file.extension.lowercase() in types && file.isFile) files.add(file)
      }
    }
    return files.sortedByDescending { it.lastModified() }.take(300).map {
      mapOf("path" to it.path, "name" to it.name, "folder" to it.parentFile?.name.orEmpty())
    }
  }
}
