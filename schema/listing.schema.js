const path = require('path');

let mongoose;
try {
  mongoose = require('mongoose');
} catch (err) {
  mongoose = require(path.resolve(__dirname, '../scripts/node_modules/mongoose'));
}

const { Schema } = mongoose;

const LISTING_CATEGORIES = ['Electronics', 'Office', 'Home', 'Accessories'];
const LISTING_STATUSES = ['open', 'pending', 'closed'];
const LISTING_ID_PATTERN = /^LISTING-\d{4}$/;

const listingSchema = new Schema(
  {
    listing_id: {
      type: String,
      cast: false,
      required: [true, 'listing_id is required'],

      match: [LISTING_ID_PATTERN, 'listing_id must match pattern ^LISTING-\\d{4}$'],
    },
    provider: {
      type: String,
      cast: false,
      required: [true, 'provider is required'],
      validate: {
        validator(value) {
          return typeof value === 'string' && value.trim().length > 0;
        },
        message: 'provider must be a non-empty string',
      },
    },
    category: {
      type: String,
      cast: false,
      required: [true, 'category is required'],
      enum: {
        values: LISTING_CATEGORIES,
        message: `category must be one of: ${LISTING_CATEGORIES.join(', ')}`,
      },
    },
    price: {
      type: Number,
      cast: false,
      required: [true, 'price is required'],
      min: [0, 'price must be >= 0'],
      validate: {
        validator(value) {
          return typeof value === 'number' && Number.isInteger(value);
        },
        message: 'price must be an integer',
      },
    },
    status: {
      type: String,
      cast: false,
      required: [true, 'status is required'],
      enum: {
        values: LISTING_STATUSES,
        message: `status must be one of: ${LISTING_STATUSES.join(', ')}`,
      },
    },
  },
  {
    collection: 'listings',
    strict: 'throw',
    versionKey: false,
  }
);

// Indexes for unique lookup and common marketplace filter queries
listingSchema.index({ listing_id: 1 }, { unique: true, name: 'idx_listing_id_unique' });
listingSchema.index({ provider: 1 }, { name: 'idx_provider' });
listingSchema.index({ category: 1 }, { name: 'idx_category' });
listingSchema.index({ status: 1 }, { name: 'idx_status' });
listingSchema.index(
  { provider: 1, category: 1, status: 1 },
  { name: 'idx_provider_category_status' }
);

const Listing = mongoose.models.Listing || mongoose.model('Listing', listingSchema);

module.exports = {
  Listing,
  listingSchema,
  LISTING_CATEGORIES,
  LISTING_STATUSES,
  LISTING_ID_PATTERN,
};
