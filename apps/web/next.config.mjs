/** @type {import('next').NextConfig} */
const repositoryName = process.env.GITHUB_REPOSITORY?.split("/")[1] ?? "";
const isUserOrOrgPagesRepo = repositoryName.toLowerCase().endsWith(".github.io");
const isGitHubPagesBuild = process.env.GITHUB_PAGES === "true";
const basePath =
  isGitHubPagesBuild && repositoryName && !isUserOrOrgPagesRepo
    ? `/${repositoryName}`
    : "";

const nextConfig = {
  output: "export",
  trailingSlash: true,
  images: {
    unoptimized: true
  },
  basePath,
  assetPrefix: basePath || undefined,
  transpilePackages: ["@mongoguard/shared"]
};

export default nextConfig;