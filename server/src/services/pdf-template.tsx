import { fileURLToPath } from "node:url";
import { Document, Font, Page, renderToBuffer, StyleSheet, Text, View } from "@react-pdf/renderer";
import { ORGANIZATION_NAME } from "../config/organization.js";
import { toBlocks } from "../utils/text-blocks.js";
import type { ProposalDocument } from "./proposal-document.js";

// The same distance from src/services and dist/services. The PDF's built-in fonts lack characters such as ₦ and ọ.
const font = (file: string) => fileURLToPath(new URL(`../../assets/fonts/${file}`, import.meta.url));
Font.register({
  family: "Inter",
  fonts: [
    { src: font("Inter-Regular.ttf"), fontWeight: 400 },
    { src: font("Inter-SemiBold.ttf"), fontWeight: 600 },
  ],
});
// Words move to the next line whole.
Font.registerHyphenationCallback((word) => [word]);

// The ink, muted and accent colours from docs/design-system.md.
const styles = StyleSheet.create({
  page: { paddingVertical: 56, paddingHorizontal: 60, fontFamily: "Inter", color: "#130F07" },
  // Not on the page: the page number is never drawn if it inherits a line height.
  body: { fontSize: 10.5, lineHeight: 1.5 },
  brand: { fontWeight: 600, color: "#C2350E", marginBottom: 20 },
  title: { fontSize: 22, fontWeight: 600, lineHeight: 1.25 },
  meta: { color: "#6E6B65", marginTop: 6 },
  heading: { fontSize: 14, fontWeight: 600, marginTop: 22, marginBottom: 6 },
  subheading: { fontWeight: 600, marginTop: 8, marginBottom: 4 },
  paragraph: { marginBottom: 8 },
  list: { marginBottom: 8 },
  item: { flexDirection: "row", marginBottom: 2 },
  bullet: { width: 14 },
  itemText: { flex: 1 },
  footer: { position: "absolute", bottom: 28, left: 60, right: 60, fontSize: 9, color: "#6E6B65", textAlign: "right" },
});

const calendarDay = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function Blocks({ content }: { content: string }) {
  return toBlocks(content).map(({ type, lines }, i) =>
    type === "list" ? (
      <View key={i} style={styles.list}>
        {lines.map((line, j) => (
          <View key={j} style={styles.item}>
            <Text style={styles.bullet}>•</Text>
            <Text style={styles.itemText}>{line}</Text>
          </View>
        ))}
      </View>
    ) : (
      <Text key={i} style={styles.paragraph}>
        {lines.join("\n")}
      </Text>
    ),
  );
}

/** Creates the PDF in memory. Nothing is stored: the approved version is the record. */
export function renderPdf({ title, companyName, preparedBy, dateOfCall, parts }: ProposalDocument) {
  return renderToBuffer(
    <Document title={`Proposal for ${companyName}`} author={ORGANIZATION_NAME} language="en-GB">
      <Page size="A4" style={styles.page}>
        <View style={styles.body}>
          <Text style={styles.brand}>{ORGANIZATION_NAME}</Text>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.meta}>Prepared by {preparedBy}</Text>
          {dateOfCall && <Text style={styles.meta}>Date: {calendarDay.format(new Date(`${dateOfCall}T00:00:00Z`))}</Text>}
          {parts.map((part) => (
            <View key={part.heading}>
              {/* Keeps a heading with the text that follows it. */}
              <Text style={styles.heading} minPresenceAhead={40}>
                {part.heading}
              </Text>
              {part.texts.map(({ heading, content }, i) => (
                <View key={i}>
                  {heading && (
                    <Text style={styles.subheading} minPresenceAhead={30}>
                      {heading}
                    </Text>
                  )}
                  <Blocks content={content} />
                </View>
              ))}
            </View>
          ))}
        </View>
        <Text style={styles.footer} fixed render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
      </Page>
    </Document>,
  );
}
