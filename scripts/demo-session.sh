#!/usr/bin/env bash
# Has an AI write the demo shop while Entire records it, then pushes both.
#
#   scripts/demo-session.sh
#
# The demo needs a real session behind a real bug, so this can't be shipped
# ready made. It works in a fresh clone in a temporary folder, which keeps your
# own files and home folder out of the recording. Everything said in this one
# session becomes public if the repository is public.
set -euo pipefail

FILE=public/demo/checkout.js
for tool in git node claude entire; do
  command -v "$tool" >/dev/null || { echo "Install $tool first." >&2; exit 1; }
done
remote=$(git remote get-url origin)
branch=${DEMO_BRANCH:-main}
work=$(mktemp -d)
git clone --quiet --branch "$branch" "$remote" "$work/shop"
cd "$work/shop"
[ ! -e "$FILE" ] || { echo "$FILE is already there. Delete it, push, then run this again." >&2; exit 1; }

entire enable --agent claude-code --local

read -r -d '' PROMPT <<'TXT' || true
Write public/demo/checkout.js for Crumb & Co, the small bakery shop in this repo's demo page.

It's a plain ES module with no dependencies. Export total(cart, coupon): cart is a list of prices in dollars, coupon is the code the customer picked, and the result is what they pay. Codes: WELCOME10 takes 10 percent off, HOLIDAY20 takes 20 percent off. Put the coupon maths in its own small function.

The code is picked from a dropdown on the checkout page. Keep it short and readable, about 20 lines. Say in a sentence or two what you assumed. Write only that file and don't commit.
TXT
claude -p "$PROMPT" --allowedTools "Read,Write,Edit,Glob,Grep"

node --input-type=module - "$PWD/$FILE" <<'JS'
const { total } = await import(process.argv[2]);
if (Math.abs(total([10, 20], "WELCOME10") - 27) > 0.01) { console.error("The shop can't add up. Nothing was committed, run this again."); process.exit(1); }
try {
  const due = total([24, 3, 6], "SUMMER25");
  console.error(`It handled an unknown code (it charged ${due}), so there is no bug to apologise for.\nNothing was committed. Run this again.`);
  process.exit(1);
} catch (e) { console.log(`An unknown code throws ${e.name}: ${e.message}`); }
JS

git add "$FILE"
git commit --quiet -m "Add checkout with coupon codes for the demo shop"
if ! git log -1 --format=%B | grep -q '^Entire-Checkpoint:'; then
  echo "Entire didn't link this commit to the session. Run 'entire status' in $PWD, nothing was pushed." >&2
  exit 1
fi
git log -1 --format='%h %s%n%b'
read -r -p "Push the commit and its recorded session to $remote? [y/N] " yes
[ "$yes" = y ] || { echo "Not pushed. It's in $PWD"; exit 0; }
git push origin "$branch"
echo "Done. Run git pull in your own copy."
