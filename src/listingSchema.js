const mongoose = require("mongoose");

const listingSchema = new mongoose.Schema({

    listing_id: {
        type: String,
        required: true,
        unique: true,
        match: /^LISTING-\d{4}$/
    },

    provider: {
        type: String,
        required: true,
        validate: {
            validator: (v) => typeof v === "string" && v.trim().length > 0,
            message: "Path `provider` cannot be whitespace-only."
        }
    },

    category: {
        type: String,
        required: true,
        enum: ["Electronics", "Office", "Home", "Accessories"]
    },

    price: {
        type: Number,
        required: true,
        min: 0,
        validate: {
            validator: Number.isInteger,
            message: "Path `{PATH}` ({VALUE}) must be an integer."
        }
    },

    status: {
        type: String,
        required: true,
        enum: ["open", "pending", "closed"]
    }

}, {
    collection: "listings",
    strict: "throw",
    versionKey: false
});

listingSchema.index({ provider: 1 });
listingSchema.index({ category: 1 });
listingSchema.index({ status: 1 });

const Listing = mongoose.models.Listing || mongoose.model("Listing", listingSchema);

module.exports = Listing;
