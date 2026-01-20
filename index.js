import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import axios from "axios";
import { MongoClient, ServerApiVersion } from "mongodb";

dotenv.config();

const app = express();
const port = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// MongoDB Connection
const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@${process.env.DB_CLUSTER}/?appName=Bill-Mnagement-cluster`;

const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

// NewsAPI Configuration
const NEWS_API_KEY =
  process.env.NEWS_API_KEY || "5d5446192eeb45b795e163c7ad13f4a8";
const NEWS_API_BASE_URL = "https://newsapi.org/v2";

let newsCollection;
let db;

async function run() {
  try {
    await client.connect();
    await client.db("admin").command({ ping: 1 });
    console.log("Successfully connected to MongoDB!");

    // Initialize database and collection
    db = client.db("newsPortalDB");
    newsCollection = db.collection("news");

    // Create indexes for better query performance
    await newsCollection.createIndex({ url: 1 }, { unique: true });
    await newsCollection.createIndex({ publishedAt: -1 });
    await newsCollection.createIndex({ category: 1 });
    await newsCollection.createIndex({ country: 1 });
    await newsCollection.createIndex({ language: 1 });

    // ==================== SINGLE API ENDPOINT ====================

    // Main endpoint: Fetch news from NewsAPI and store in database
    app.post("/api/news", async (req, res) => {
      try {
        const {
          country = "us",
          category,
          language = "en",
          sources,
          q,
          pageSize = 100,
          startDate,
          endDate,
          page = 1,
          limit = 20,
        } = req.body;

        // Step 1: Fetch news from NewsAPI
        let apiUrl = `${NEWS_API_BASE_URL}/top-headlines?`;
        const params = new URLSearchParams();

        if (country) params.append("country", country);
        if (category) params.append("category", category);
        if (language) params.append("language", language);
        if (sources) params.append("sources", sources);
        if (q) params.append("q", q);
        params.append("pageSize", pageSize);
        params.append("apiKey", NEWS_API_KEY);

        apiUrl += params.toString();

        // Fetch from NewsAPI
        const response = await axios.get(apiUrl);

        if (response.data.status !== "ok") {
          return res.status(400).json({
            success: false,
            message: "Failed to fetch news from NewsAPI",
            error: response.data.message,
          });
        }

        const articles = response.data.articles;

        // Step 2: Store articles in database
        const newsToStore = articles.map((article) => ({
          source: {
            id: article.source.id,
            name: article.source.name,
          },
          author: article.author,
          title: article.title,
          description: article.description,
          url: article.url,
          urlToImage: article.urlToImage,
          publishedAt: new Date(article.publishedAt),
          content: article.content,
          category: category || "general",
          country: country,
          language: language,
          fetchedAt: new Date(),
        }));

        // Use bulkWrite for better performance with upsert
        const bulkOps = newsToStore.map((news) => ({
          updateOne: {
            filter: { url: news.url },
            update: { $set: news },
            upsert: true,
          },
        }));

        let dbStats = { inserted: 0, updated: 0 };
        if (bulkOps.length > 0) {
          const result = await newsCollection.bulkWrite(bulkOps);
          dbStats = {
            inserted: result.upsertedCount,
            updated: result.modifiedCount,
          };
        }

        // Step 3: Apply filters and return stored news
        const filter = {};
        if (country) filter.country = country;
        if (category) {
          const categories = category.split(",");
          filter.category = { $in: categories };
        }
        if (language) filter.language = language;
        if (sources) filter["source.name"] = { $regex: sources, $options: "i" };

        // Date range filter
        if (startDate || endDate) {
          filter.publishedAt = {};
          if (startDate) filter.publishedAt.$gte = new Date(startDate);
          if (endDate) filter.publishedAt.$lte = new Date(endDate);
        }

        // Pagination
        const skip = (parseInt(page) - 1) * parseInt(limit);
        const total = await newsCollection.countDocuments(filter);

        // Fetch filtered news from database
        const news = await newsCollection
          .find(filter)
          .sort({ publishedAt: -1 })
          .skip(skip)
          .limit(parseInt(limit))
          .toArray();

        // Step 4: Return response
        res.json({
          success: true,
          message: "News fetched, stored, and retrieved successfully",
          stats: {
            fetchedFromAPI: articles.length,
            insertedToDB: dbStats.inserted,
            updatedInDB: dbStats.updated,
            totalInResponse: news.length,
          },
          data: news,
          pagination: {
            total,
            page: parseInt(page),
            limit: parseInt(limit),
            totalPages: Math.ceil(total / parseInt(limit)),
          },
          filters: {
            country,
            category,
            language,
            sources,
            startDate,
            endDate,
          },
        });
      } catch (error) {
        console.error("Error processing news:", error.message);
        res.status(500).json({
          success: false,
          message: "Error processing news",
          error: error.response?.data?.message || error.message,
        });
      }
    });

  } catch (error) {
    console.error("MongoDB connection error:", error);
    process.exit(1);
  }
}

// Handle graceful shutdown
process.on("SIGINT", async () => {
  console.log("\nShutting down gracefully...");
  await client.close();
  process.exit(0);
});

run().catch(console.dir);
